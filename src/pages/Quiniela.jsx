import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import { Link, useNavigate } from "react-router-dom";
import { obtenerHoraMexico } from "../services/horario";

export default function Quiniela() {
  const navigate = useNavigate();

  const [partidos, setPartidos] = useState([]);
  const [pronosticos, setPronosticos] = useState({});
  const [jornadaActiva, setJornadaActiva] = useState(null);
  const [jornadaCerrada, setJornadaCerrada] = useState(false);
  const [quinielaGuardada, setQuinielaGuardada] = useState([]);

  const [jornadas, setJornadas] = useState([]);
  const [jornadaSeleccionadaPDF, setJornadaSeleccionadaPDF] = useState("");
  const [cargandoPDF, setCargandoPDF] = useState(false);

  const [mostrarModal, setMostrarModal] = useState(false);

  // Modalidad de participación por temporada
  const [modalidad, setModalidad] = useState(null);
  const [temporadaId, setTemporadaId] = useState(null);
  const [cargandoPerfil, setCargandoPerfil] = useState(true);
  const [guardandoModalidad, setGuardandoModalidad] = useState(false);
  const [mensajeModalidad, setMensajeModalidad] = useState("");
  const [puedeCambiarModalidad, setPuedeCambiarModalidad] = useState(false);

  // =====================================================
  // ESTADOS DE TELEGRAM
  // =====================================================

  const [telegramVinculado, setTelegramVinculado] = useState(false);
  const [cargandoTelegram, setCargandoTelegram] = useState(true);
  const [procesandoTelegram, setProcesandoTelegram] = useState(false);
  const [mensajeTelegram, setMensajeTelegram] = useState("");

  // =====================================================
  // CONSULTAR ESTADO DE TELEGRAM
  // =====================================================

  const consultarEstadoTelegram = async () => {
    setCargandoTelegram(true);

    try {
      const { data, error } = await supabase.functions.invoke(
        "telegram-link",
        {
          body: {
            action: "status"
          }
        }
      );

      if (error) throw error;

      if (!data?.ok) {
        throw new Error(
          data?.error || "No se pudo consultar el estado de Telegram."
        );
      }

      setTelegramVinculado(data.vinculado === true);
      setMensajeTelegram("");

    } catch (error) {
      console.error("Error consultando Telegram:", error);

      setMensajeTelegram(
        error.message || "No se pudo consultar Telegram."
      );

    } finally {
      setCargandoTelegram(false);
    }
  };

  // =====================================================
  // GESTIONAR VINCULACIÓN Y DESVINCULACIÓN DE TELEGRAM
  // =====================================================

  const gestionarTelegram = async () => {
    if (procesandoTelegram || cargandoTelegram) return;

    // =================================================
    // DESVINCULAR TELEGRAM
    // =================================================

    if (telegramVinculado) {
      const confirmar = window.confirm(
        "¿Deseas desvincular tu cuenta de Telegram?\n\n" +
        "Después podrás vincular otra cuenta desde esta aplicación."
      );

      if (!confirmar) return;

      setProcesandoTelegram(true);
      setMensajeTelegram("");

      try {
        const { data, error } = await supabase.functions.invoke(
          "telegram-link",
          {
            body: {
              action: "unlink"
            }
          }
        );

        if (error) throw error;

        if (!data?.ok) {
          throw new Error(
            data?.error || "No se pudo desvincular Telegram."
          );
        }

        setTelegramVinculado(false);

        setMensajeTelegram("");

        alert(
          "✅ Tu cuenta de Telegram fue desvinculada correctamente."
        );

      } catch (error) {
        console.error("Error desvinculando Telegram:", error);

        alert(
          error.message || "No fue posible desvincular Telegram."
        );

      } finally {
        setProcesandoTelegram(false);
      }

      return;
    }

    // =================================================
    // GENERAR ENLACE TEMPORAL DE VINCULACIÓN
    // =================================================

    // Abrir la ventana antes de la petición para evitar
    // que el navegador bloquee la apertura de Telegram.
    const ventana = window.open("about:blank", "_blank");

    setProcesandoTelegram(true);
    setMensajeTelegram("");

    try {
      const { data, error } = await supabase.functions.invoke(
        "telegram-link",
        {
          body: {
            action: "create"
          }
        }
      );

      if (error) throw error;

      if (!data?.ok) {
        throw new Error(
          data?.error || "No se pudo generar el enlace de Telegram."
        );
      }

      // Si el backend detecta que ya está vinculada,
      // actualizamos el estado sin crear otro enlace.
      if (data.vinculado) {
        if (ventana) {
          ventana.close();
        }

        setTelegramVinculado(true);

        alert("Tu cuenta de Telegram ya está vinculada.");

        return;
      }

      // La función telegram-link devuelve la propiedad "enlace".
      if (!data.enlace) {
        throw new Error(
          "No se recibió el enlace temporal de Telegram."
        );
      }

      // Abrir el enlace temporal del bot.
      if (ventana) {
        ventana.location.href = data.enlace;
      } else {
        // Alternativa si el navegador bloqueó la ventana emergente.
        window.location.href = data.enlace;
      }

    } catch (error) {
      if (ventana) {
        ventana.close();
      }

      console.error("Error iniciando vinculación de Telegram:", error);

      alert(
        error.message || "No fue posible iniciar la vinculación de Telegram."
      );

    } finally {
      setProcesandoTelegram(false);
    }
  };

  // =====================================================
  // CARGA INICIAL
  // =====================================================

  useEffect(() => {
    cargarDatosIniciales();
  }, []);

  // =====================================================
  // CONSULTAR VINCULACIÓN DE TELEGRAM
  // =====================================================

  useEffect(() => {
    consultarEstadoTelegram();
  }, []);

  useEffect(() => {
    const validarSesion = async () => {
      const {
        data: { session }
      } = await supabase.auth.getSession();

      if (!session) {
        navigate("/", { replace: true });
      }
    };

    validarSesion();
  }, [navigate]);

  // Enviar directamente a Survivor cuando esa sea la modalidad.
  useEffect(() => {
    if (!cargandoPerfil && modalidad === "survivor") {
      navigate("/survivor", { replace: true });
    }
  }, [cargandoPerfil, modalidad, navigate]);

  // =====================================================
  // ACTUALIZAR AUTOMÁTICAMENTE EL ESTADO DE CIERRE
  // =====================================================

  useEffect(() => {
    if (!jornadaActiva) {
      setJornadaCerrada(false);
      setPuedeCambiarModalidad(false);
      return;
    }

    let cancelado = false;

    const revisarCierre = async () => {
      try {
        const horaMexico = await obtenerHoraMexico();

        const cerrada =
          jornadaActiva.activa !== true ||
          !jornadaActiva.fecha_limite ||
          horaMexico.getTime() >=
            new Date(jornadaActiva.fecha_limite).getTime();

        if (!cancelado) {
          setJornadaCerrada(cerrada);
          setPuedeCambiarModalidad(!cerrada);
        }
      } catch (error) {
        console.error("Error revisando cierre de jornada:", error);
      }
    };

    revisarCierre();

    const intervalo = setInterval(revisarCierre, 30000);

    return () => {
      cancelado = true;
      clearInterval(intervalo);
    };
  }, [jornadaActiva]);

  // =====================================================
  // CARGA INICIAL
  // =====================================================

  const cargarDatosIniciales = async () => {
    setCargandoPerfil(true);
    setMensajeModalidad("");

    try {
      const ahora = await obtenerHoraMexico();

      const {
        data: { user },
        error: errorUsuario
      } = await supabase.auth.getUser();

      if (errorUsuario || !user) {
        navigate("/", { replace: true });
        return;
      }

      // Buscar exclusivamente la temporada activa.
      const {
        data: temporadas,
        error: errorTemporada
      } = await supabase
        .from("temporadas")
        .select("id")
        .eq("activa", true);

      if (errorTemporada) throw errorTemporada;

      if (!temporadas || temporadas.length !== 1) {
        setMensajeModalidad(
          "No existe una temporada activa válida. Contacta al administrador."
        );

        setTemporadaId(null);
        setJornadaActiva(null);
        setJornadaCerrada(false);
        setPuedeCambiarModalidad(false);
        setPartidos([]);
        setPronosticos({});
        setQuinielaGuardada([]);
        setJornadas([]);

        return;
      }

      const temporada = temporadas[0];

      setTemporadaId(temporada.id);

      // Consultar modalidad del participante en la temporada activa.
      const {
        data: participacion,
        error: errorParticipacion
      } = await supabase
        .from("participacion_temporada")
        .select("modalidad")
        .eq("temporada_id", temporada.id)
        .eq("usuario_id", user.id)
        .maybeSingle();

      if (errorParticipacion) throw errorParticipacion;

      setModalidad(participacion?.modalidad || null);

      // =================================================
      // CONSULTAR JORNADAS SOLO DE LA TEMPORADA ACTIVA
      // =================================================

      const {
        data: todasJornadas,
        error: errorJornadas
      } = await supabase
        .from("jornadas")
        .select("*")
        .eq("temporada_id", temporada.id)
        .order("id", { ascending: false });

      if (errorJornadas) throw errorJornadas;

      const jornadasTemporada = todasJornadas || [];

      // Para el PDF se muestran las jornadas cerradas
      // de esta temporada, incluidas las cerradas manualmente.
      const jornadasCerradas = jornadasTemporada.filter((j) => {
        return (
          j.activa !== true ||
          !j.fecha_limite ||
          ahora.getTime() >=
            new Date(j.fecha_limite).getTime()
        );
      });

      setJornadas(jornadasCerradas);

      if (jornadasCerradas.length > 0) {
        setJornadaSeleccionadaPDF(
          jornadasCerradas[0].id.toString()
        );
      } else {
        setJornadaSeleccionadaPDF("");
      }

      // =================================================
      // IDENTIFICAR JORNADA QUE SE DEBE MOSTRAR
      // =================================================

      const jornadasActivas = jornadasTemporada.filter(
        (j) => j.activa === true
      );

      if (jornadasActivas.length > 1) {
        throw new Error(
          "Hay más de una jornada activa en esta temporada. Contacta al administrador."
        );
      }

      // Si hay jornada activa, se muestra esa.
      // Si no hay, se muestra la última jornada creada.
      const jornada =
        jornadasActivas[0] ||
        jornadasTemporada[0] ||
        null;

      if (!jornada) {
        setJornadaActiva(null);
        setJornadaCerrada(false);
        setPuedeCambiarModalidad(false);
        setPartidos([]);
        setPronosticos({});
        setQuinielaGuardada([]);

        return;
      }

      setJornadaActiva(jornada);

      const cerrada =
        jornada.activa !== true ||
        !jornada.fecha_limite ||
        ahora.getTime() >=
          new Date(jornada.fecha_limite).getTime();

      setJornadaCerrada(cerrada);
      setPuedeCambiarModalidad(!cerrada);

      // IMPORTANTE:
      // También se cargan partidos y pronósticos cuando
      // la jornada está cerrada. Solo se bloquea su edición.
      await cargarMiQuiniela(jornada.id);
      await cargarPartidos(jornada.id);

    } catch (error) {
      console.error("Error cargando datos iniciales:", error);

      setMensajeModalidad(
        error.message || "No fue posible cargar tu información."
      );

    } finally {
      setCargandoPerfil(false);
    }
  };

  // =====================================================
  // CARGAR PARTIDOS
  // =====================================================

  const cargarPartidos = async (jornadaId) => {
    if (!jornadaId) {
      setPartidos([]);
      return;
    }

    const { data, error } = await supabase
      .from("partidos")
      .select(
        "id, jornada_id, jornada_original, local, visitante, resultado, pospuesto, reactivado"
      )
      .eq("jornada_id", jornadaId)
      .order("id");

    if (error) {
      console.error("Error cargando partidos:", error);
      setPartidos([]);
      return;
    }

    setPartidos(data || []);
  };

  // =====================================================
  // CARGAR QUINIELA DEL PARTICIPANTE
  // =====================================================

  const cargarMiQuiniela = async (jornadaId) => {
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user || !jornadaId) {
      setQuinielaGuardada([]);
      setPronosticos({});
      return;
    }

    const { data, error } = await supabase
      .from("quinielas")
      .select("*")
      .eq("usuario_id", user.id)
      .eq("jornada_id", jornadaId);

    if (error) {
      console.error("Error cargando quiniela:", error);
      setQuinielaGuardada([]);
      setPronosticos({});
      return;
    }

    setQuinielaGuardada(data || []);

    const nuevosPronosticos = {};

    data?.forEach((item) => {
      nuevosPronosticos[item.partido_id] = item.pronostico;
    });

    setPronosticos(nuevosPronosticos);
  };

  // =====================================================
  // ELEGIR O CAMBIAR MODALIDAD
  // =====================================================

  const elegirModalidad = async (nuevaModalidad) => {
    if (guardandoModalidad) return;

    if (
      !["ambas", "quiniela", "survivor"].includes(nuevaModalidad)
    ) {
      return;
    }

    if (modalidad === nuevaModalidad) return;

    // La selección inicial y los cambios requieren
    // una jornada vigente y abierta.
    if (
      !jornadaActiva ||
      jornadaActiva.activa !== true ||
      jornadaCerrada ||
      !jornadaActiva.fecha_limite
    ) {
      alert(
        "🔒 No puedes elegir o cambiar tu modalidad porque la jornada está cerrada o no existe una jornada abierta."
      );
      return;
    }

    const horaMexico = await obtenerHoraMexico();

    if (
      horaMexico.getTime() >=
      new Date(jornadaActiva.fecha_limite).getTime()
    ) {
      setJornadaCerrada(true);
      setPuedeCambiarModalidad(false);

      alert(
        "🔒 El plazo para elegir o cambiar tu modalidad ha terminado."
      );

      return;
    }

    if (modalidad && !puedeCambiarModalidad) {
      alert(
        "🔒 El plazo para cambiar tu modalidad ha terminado."
      );
      return;
    }

    if (modalidad) {
      const confirmar = window.confirm(
        `¿Deseas cambiar de ${modalidad.toUpperCase()} a ${nuevaModalidad.toUpperCase()}?\n\n` +
        "Las selecciones de la modalidad que abandones en la jornada activa serán eliminadas. Esta operación no se puede deshacer."
      );

      if (!confirmar) return;
    }

    setGuardandoModalidad(true);
    setMensajeModalidad("");

    try {
      const {
        data: { session },
        error: errorSesion
      } = await supabase.auth.getSession();

      if (errorSesion || !session) {
        alert(
          "Tu sesión no está activa. Inicia sesión nuevamente."
        );

        navigate("/");
        return;
      }

      const { data, error } = await supabase.functions.invoke(
        "clever-action",
        {
          body: {
            action: "choose_modality",
            modalidad: nuevaModalidad
          }
        }
      );

      if (error) {
        throw new Error(
          error.message || "No se pudo cambiar la modalidad."
        );
      }

      if (!data?.success) {
        throw new Error(
          data?.message || "No se pudo actualizar tu modalidad."
        );
      }

      setModalidad(nuevaModalidad);

      alert("✅ Tu modalidad se actualizó correctamente.");

      if (nuevaModalidad === "survivor") {
        navigate("/survivor", { replace: true });
      } else {
        await cargarDatosIniciales();
      }

    } catch (error) {
      console.error("Error cambiando modalidad:", error);

      alert(
        error.message || "Ocurrió un error al cambiar tu modalidad."
      );

    } finally {
      setGuardandoModalidad(false);
    }
  };

  // =====================================================
  // CERRAR SESIÓN
  // =====================================================

  const cerrarSesion = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  // =====================================================
  // ACTUALIZAR PRONÓSTICO
  // =====================================================

  const actualizarPronostico = (partidoId, valor) => {
    if (
      jornadaCerrada ||
      jornadaActiva?.activa !== true
    ) {
      return;
    }

    setPronosticos({
      ...pronosticos,
      [partidoId]: valor
    });
  };

  // =====================================================
  // GUARDAR QUINIELA
  // =====================================================

  const guardarQuiniela = async () => {
    if (modalidad !== "ambas" && modalidad !== "quiniela") {
      alert(
        "No tienes habilitada la modalidad Quiniela."
      );
      return;
    }

    if (!jornadaActiva) {
      alert("No existe una jornada para guardar.");
      return;
    }

    if (
      jornadaActiva.activa !== true ||
      jornadaCerrada ||
      !jornadaActiva.fecha_limite
    ) {
      setJornadaCerrada(true);
      setPuedeCambiarModalidad(false);

      alert(
        "🔒 La jornada ya fue cerrada. No se permiten modificaciones."
      );

      return;
    }

    const horaMexico = await obtenerHoraMexico();

    if (
      horaMexico.getTime() >=
      new Date(jornadaActiva.fecha_limite).getTime()
    ) {
      setJornadaCerrada(true);
      setPuedeCambiarModalidad(false);

      alert(
        "🔒 El plazo para guardar tu quiniela ha terminado."
      );

      return;
    }

    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (!user) {
      alert(
        "Tu sesión no está activa. Inicia sesión nuevamente."
      );

      navigate("/");
      return;
    }

    const registros = Object.entries(pronosticos).map(
      ([partidoId, valor]) => ({
        usuario: user.email,
        usuario_id: user.id,
        partido_id: Number(partidoId),
        pronostico: valor,
        jornada_id: jornadaActiva.id,
        fecha_envio: horaMexico.toISOString()
      })
    );

    if (registros.length === 0) {
      alert("Debes realizar al menos un pronóstico.");
      return;
    }

    const { error: deleteError } = await supabase
      .from("quinielas")
      .delete()
      .eq("usuario_id", user.id)
      .eq("jornada_id", jornadaActiva.id);

    if (deleteError) {
      alert(deleteError.message);
      return;
    }

    const { data, error } = await supabase
      .from("quinielas")
      .insert(registros)
      .select();

    if (error) {
      alert(error.message);
      return;
    }

    setQuinielaGuardada(data || []);

    const nuevosPronosticos = {};

    data?.forEach((item) => {
      nuevosPronosticos[item.partido_id] = item.pronostico;
    });

    setPronosticos(nuevosPronosticos);

    alert("✅ Quiniela guardada correctamente");
  };

  // =====================================================
  // EXPORTAR PDF
  // =====================================================

  const exportarPDF = async () => {
    if (!jornadaSeleccionadaPDF) {
      alert(
        "Por favor selecciona una jornada para descargar."
      );
      return;
    }

    const jornadaAExportar = jornadas.find(
      (j) => j.id.toString() === jornadaSeleccionadaPDF
    );

    if (!jornadaAExportar) {
      alert("La jornada seleccionada no está disponible.");
      return;
    }

    try {
      setCargandoPDF(true);

      const { default: jsPDF } = await import("jspdf");
      const { default: autoTable } = await import("jspdf-autotable");

      const { data: partidosData, error: errorPartidos } =
        await supabase
          .from("partidos")
          .select("id, local, visitante, resultado")
          .eq("jornada_id", jornadaSeleccionadaPDF)
          .order("id");

      if (errorPartidos) throw errorPartidos;

      const { data: quinielasData, error: errorQuinielas } =
        await supabase
          .from("quinielas")
          .select("usuario_id, partido_id, pronostico")
          .eq("jornada_id", jornadaSeleccionadaPDF);

      if (errorQuinielas) throw errorQuinielas;

      const { data: perfiles, error: errorPerfiles } =
        await supabase
          .from("profiles")
          .select("id, nombre, nombre_usuario, nombre_completo");

      if (errorPerfiles) throw errorPerfiles;

      const usuarios = [
        ...new Set(
          quinielasData?.map((q) => q.usuario_id) || []
        )
      ];

      const columnas = [
        "Partido",
        "Resultado",
        ...usuarios.map((usuarioId) => {
          const perfil = perfiles?.find(
            (p) => p.id === usuarioId
          );

          return (
            perfil?.nombre_usuario ||
            perfil?.nombre ||
            perfil?.nombre_completo ||
            usuarioId
          );
        })
      ];

      const aciertos = {};

      usuarios.forEach((usuarioId) => {
        aciertos[usuarioId] = 0;
      });

      const filas = (partidosData || []).map((partido) => {
        const fila = [
          `${partido.local} vs ${partido.visitante}`,
          partido.resultado || "-"
        ];

        usuarios.forEach((usuarioId) => {
          const pronostico = quinielasData?.find(
            (q) =>
              Number(q.partido_id) === Number(partido.id) &&
              q.usuario_id === usuarioId
          );

          let valor = "-";

          if (pronostico) {
            valor = pronostico.pronostico;

            if (
              partido.resultado &&
              pronostico.pronostico === partido.resultado
            ) {
              aciertos[usuarioId]++;
            }
          }

          fila.push(valor);
        });

        return fila;
      });

      const filaTotales = [
        "TOTAL",
        "",
        ...usuarios.map(
          (usuarioId) => aciertos[usuarioId]
        )
      ];

      filas.push(filaTotales);

      const doc = new jsPDF("landscape");

      doc.setFontSize(18);

      doc.text(
        `Quinielas - ${jornadaAExportar.nombre}`,
        14,
        15
      );

      autoTable(doc, {
        head: [columnas],
        body: filas,
        startY: 22,
        theme: "grid",
        styles: {
          fontSize: 8,
          halign: "center",
          valign: "middle"
        },
        headStyles: {
          fillColor: [22, 163, 74],
          textColor: 255,
          fontStyle: "bold"
        },
        didParseCell: (data) => {
          if (
            data.section === "body" &&
            data.row.index === filas.length - 1
          ) {
            data.cell.styles.fillColor = [230, 230, 230];
            data.cell.styles.fontStyle = "bold";
            return;
          }

          if (
            data.section !== "body" ||
            data.column.index < 2
          ) {
            return;
          }

          const fila = filas[data.row.index];

          if (!fila) return;

          if (
            fila[1] !== "-" &&
            fila[1] !== null &&
            data.cell.raw === fila[1]
          ) {
            data.cell.styles.textColor = [22, 163, 74];
            data.cell.styles.fontStyle = "bold";
          }
        }
      });

      const nombreArchivo =
        `Quinielas_${jornadaAExportar.nombre.replace(/\s+/g, "_")}.pdf`;

      doc.save(nombreArchivo);

    } catch (err) {
      console.error("Error generando PDF:", err);
      alert("Ocurrió un error al generar el PDF.");

    } finally {
      setCargandoPDF(false);
    }
  };

  // =====================================================
  // PANTALLA DE CARGA
  // =====================================================

  if (cargandoPerfil) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200 text-center max-w-sm w-full">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-orange-500 border-t-transparent mx-auto mb-4"></div>

          <p className="text-lg font-bold text-slate-800">
            Cargando tu perfil...
          </p>
        </div>
      </div>
    );
  }

  // =====================================================
  // PANTALLA DE ELECCIÓN INICIAL DE MODALIDAD
  // =====================================================

  if (!modalidad) {
    const puedeElegirModalidad =
      !!jornadaActiva &&
      jornadaActiva.activa === true &&
      !jornadaCerrada &&
      !!jornadaActiva.fecha_limite;

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-xl border border-slate-200 p-8 max-w-lg w-full">

          <div className="text-center mb-7">
            <div className="text-5xl mb-4">🏆</div>

            <h1 className="text-2xl font-black text-slate-900 mb-2">
              Elige tu modalidad
            </h1>

            <p className="text-slate-500">
              Selecciona cómo deseas participar esta temporada.
            </p>
          </div>

          {!puedeElegirModalidad && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-5 text-red-800 text-sm font-medium">
              <p className="font-black mb-1">
                🔒 Selección de modalidad cerrada
              </p>

              {jornadaActiva ? (
                <p>
                  La jornada actual ya está cerrada. No es posible elegir una modalidad hasta que exista una nueva jornada abierta.
                </p>
              ) : (
                <p>
                  No hay una jornada abierta en la temporada actual. Podrás elegir tu modalidad cuando el administrador habilite una jornada.
                </p>
              )}
            </div>
          )}

          <div className="space-y-4">

            {[
              {
                id: "ambas",
                titulo: "Quiniela + Survivor",
                descripcion: "Participa en los dos juegos.",
                icono: "⚽🔥"
              },
              {
                id: "quiniela",
                titulo: "Solo Quiniela",
                descripcion: "Participa únicamente en pronósticos.",
                icono: "⚽"
              },
              {
                id: "survivor",
                titulo: "Solo Survivor",
                descripcion: "Participa únicamente en Survivor.",
                icono: "🦖"
              }
            ].map((opcion) => (
              <button
                key={opcion.id}
                onClick={() => elegirModalidad(opcion.id)}
                disabled={
                  guardandoModalidad ||
                  !puedeElegirModalidad
                }
                className="w-full text-left border-2 border-slate-200 rounded-2xl p-5 hover:border-orange-400 hover:bg-orange-50 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="flex items-center gap-4">
                  <span className="text-3xl">
                    {opcion.icono}
                  </span>

                  <div>
                    <h2 className="font-black text-slate-900">
                      {opcion.titulo}
                    </h2>

                    <p className="text-sm text-slate-500">
                      {opcion.descripcion}
                    </p>
                  </div>
                </div>
              </button>
            ))}

          </div>

          {guardandoModalidad && (
            <p className="text-center text-orange-600 font-bold mt-5">
              Guardando tu modalidad...
            </p>
          )}

          {mensajeModalidad && (
            <p className="text-center text-red-600 mt-5">
              {mensajeModalidad}
            </p>
          )}

        </div>
      </div>
    );
  }

  // =====================================================
  // DATOS DE PRESENTACIÓN
  // =====================================================

  const puedeGuardar =
    !jornadaCerrada &&
    jornadaActiva?.activa === true &&
    !!jornadaActiva?.fecha_limite &&
    (modalidad === "ambas" || modalidad === "quiniela");

  const pronosticosCompletados =
    Object.keys(pronosticos).length;

  const partidosDisponibles = partidos.filter(
    (p) => !p.pospuesto || p.reactivado
  ).length;

  const progresoPorcentaje = Math.round(
    (pronosticosCompletados /
      Math.max(partidosDisponibles, 1)) *
      100
  );

  const nombreModalidad = {
    ambas: "Quiniela + Survivor",
    quiniela: "Solo Quiniela",
    survivor: "Solo Survivor"
  };

  const fechaLimiteFormateada = jornadaActiva?.fecha_limite
    ? new Date(jornadaActiva.fecha_limite).toLocaleString(
        "es-MX",
        {
          timeZone: "America/Mexico_City",
          dateStyle: "medium",
          timeStyle: "short"
        }
      )
    : "No definida";

  // =====================================================
  // INTERFAZ PRINCIPAL
  // =====================================================

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">

        {/* HEADER */}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">

          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-3">
              <span className="text-orange-500">⚽</span>
              Mi Quiniela
            </h1>

            {jornadaActiva && (
              <div className="text-slate-500 font-medium mt-2 flex flex-wrap items-center gap-2">
                <span className="bg-slate-900 text-white text-xs font-bold px-2 py-0.5 rounded uppercase tracking-wide">
                  {jornadaActiva.nombre}
                </span>

                {jornadaCerrada ? (
                  <span className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-full px-3 py-1">
                    🔒 Jornada cerrada
                  </span>
                ) : (
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-3 py-1">
                    🟢 Jornada abierta
                  </span>
                )}
              </div>
            )}
          </div>

          {/* PERFIL, TELEGRAM Y CERRAR SESIÓN */}

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">

            <button
              onClick={() => navigate("/perfil")}
              className="px-4 py-2 text-sm font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors flex items-center gap-2"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5.121 17.804A9 9 0 0112 15a9 9 0 016.879 2.804M15 9a3 3 0 11-6 0 3 3 0 016 0zm6 3a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>

              MI PERFIL
            </button>

            {/* BOTÓN DE VINCULACIÓN DE TELEGRAM */}

            <button
              type="button"
              onClick={gestionarTelegram}
              disabled={cargandoTelegram || procesandoTelegram}
              className={`px-4 py-2 text-sm font-bold text-white rounded-xl transition-colors flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed ${
                telegramVinculado
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-sky-500 hover:bg-sky-600"
              }`}
            >
              {cargandoTelegram
                ? "⌛ Consultando..."
                : procesandoTelegram
                  ? "⌛ Procesando..."
                  : telegramVinculado
                    ? "✓ Telegram vinculado"
                    : "✈️ Vincular Telegram"}
            </button>

            <button
              onClick={cerrarSesion}
              className="px-4 py-2 text-sm font-medium text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
            >
              Cerrar Sesión
            </button>

          </div>
        </div>

        {/* ESTADO DE VINCULACIÓN DE TELEGRAM */}

        {mensajeTelegram && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-800">
            {mensajeTelegram}
          </div>
        )}

        {telegramVinculado && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-sm text-emerald-800">
            <strong>✓ Telegram vinculado.</strong>
            {" "}
            Tu cuenta está conectada. Si necesitas cambiar de cuenta de Telegram, pulsa el botón verde para desvincularla primero.
          </div>
        )}

        {/* ESTADO Y FECHA DE CIERRE */}

        {jornadaActiva && (
          <div
            className={`rounded-2xl border p-5 ${
              jornadaCerrada
                ? "bg-red-50 border-red-200"
                : "bg-emerald-50 border-emerald-200"
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">

              <div>
                <p
                  className={`text-xs font-black uppercase tracking-wider ${
                    jornadaCerrada
                      ? "text-red-700"
                      : "text-emerald-700"
                  }`}
                >
                  Estado de la jornada
                </p>

                <h2
                  className={`text-xl font-black mt-1 ${
                    jornadaCerrada
                      ? "text-red-900"
                      : "text-emerald-900"
                  }`}
                >
                  {jornadaCerrada
                    ? "Jornada cerrada"
                    : "Jornada abierta"}
                </h2>
              </div>

              <div className="text-sm">
                <p className="font-bold text-slate-600">
                  Cierre de jornada y pronósticos
                </p>

                <p className="font-black text-slate-900 mt-1">
                  {fechaLimiteFormateada}
                </p>
              </div>

            </div>

            <p
              className={`text-sm mt-3 ${
                jornadaCerrada
                  ? "text-red-800"
                  : "text-emerald-800"
              }`}
            >
              {jornadaCerrada
                ? jornadaActiva.activa !== true
                  ? "El administrador cerró esta jornada. Tus pronósticos y resultados siguen disponibles, pero ya no pueden modificarse."
                  : "El tiempo para elegir tus pronósticos terminó. La jornada está cerrada. Tus datos permanecen disponibles."
                : "Puedes realizar y modificar tus pronósticos hasta la fecha y hora indicadas. Este es también el cierre de la jornada."}
            </p>
          </div>
        )}

        {!jornadaActiva && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-amber-900">
            <p className="font-black">
              No hay jornadas disponibles
            </p>

            <p className="text-sm mt-1">
              No se ha creado una jornada en la temporada activa.
            </p>
          </div>
        )}

        {/* MODALIDAD ACTUAL Y CAMBIO */}

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">

            <div>
              <p className="text-xs font-black text-slate-400 uppercase tracking-wider">
                Tu modalidad de participación
              </p>

              <h2 className="text-lg font-black text-slate-900 mt-1">
                {nombreModalidad[modalidad]}
              </h2>
            </div>

            {puedeCambiarModalidad ? (
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-3 py-1.5">
                Puedes cambiar tu modalidad
              </span>
            ) : (
              <span className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-full px-3 py-1.5">
                Cambio de modalidad cerrado
              </span>
            )}

          </div>

          {puedeCambiarModalidad && (
            <>
              <p className="text-sm text-slate-500 mb-3">
                Puedes cambiar tu modalidad antes del cierre de la jornada.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">

                {[
                  {
                    id: "ambas",
                    titulo: "Ambas"
                  },
                  {
                    id: "quiniela",
                    titulo: "Solo Quiniela"
                  },
                  {
                    id: "survivor",
                    titulo: "Solo Survivor"
                  }
                ].map((opcion) => (
                  <button
                    key={opcion.id}
                    onClick={() => elegirModalidad(opcion.id)}
                    disabled={
                      guardandoModalidad ||
                      modalidad === opcion.id
                    }
                    className={`px-3 py-3 rounded-xl border-2 text-sm font-bold transition-all ${
                      modalidad === opcion.id
                        ? "bg-orange-100 border-orange-400 text-orange-800"
                        : "bg-white border-slate-200 text-slate-600 hover:border-orange-300 hover:bg-orange-50"
                    } disabled:opacity-60`}
                  >
                    {modalidad === opcion.id
                      ? `✓ ${opcion.titulo}`
                      : opcion.titulo}
                  </button>
                ))}

              </div>

              {guardandoModalidad && (
                <p className="text-sm text-orange-600 font-bold mt-3">
                  Actualizando modalidad...
                </p>
              )}
            </>
          )}

          {!puedeCambiarModalidad && jornadaActiva && (
            <p className="text-sm text-slate-500">
              La jornada está cerrada. Tu modalidad queda bloqueada hasta la siguiente oportunidad habilitada.
            </p>
          )}

        </div>

        {/* SURVIVOR CTA */}

        {modalidad === "ambas" && (
          <Link
            to="/survivor"
            className="block bg-orange-50 border-2 border-orange-200 rounded-2xl p-5 hover:border-orange-400 hover:shadow-md transition-all duration-300 group"
          >
            <div className="flex items-center justify-between gap-4">

              <div className="flex items-center gap-4">

                <div className="bg-orange-500 text-white p-3 rounded-xl shadow-sm">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-7 w-7"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z"
                    />
                  </svg>
                </div>

                <div>
                  <h3 className="text-orange-700 font-black text-xl tracking-tight">
                    MODO SURVIVOR
                  </h3>

                  <p className="text-slate-600 text-sm font-medium">
                    Elige al equipo que sobrevivirá esta jornada
                  </p>
                </div>

              </div>

              <span className="hidden sm:flex bg-orange-500 text-white px-5 py-2.5 rounded-xl font-bold text-sm group-hover:translate-x-1 transition-transform duration-300 items-center gap-2 shadow-sm">
                ENTRAR →
              </span>

            </div>
          </Link>
        )}

        {/* PROGRESS BAR */}

        {jornadaActiva &&
          (modalidad === "ambas" || modalidad === "quiniela") && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">

              <div className="flex justify-between items-center mb-3">

                <span className="text-sm font-bold text-slate-600 uppercase tracking-wide">
                  Progreso
                </span>

                <span className="text-sm font-black text-orange-600">
                  {pronosticosCompletados} / {partidosDisponibles} completados
                </span>

              </div>

              <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-orange-500 to-amber-500 h-3 rounded-full transition-all duration-700 ease-out"
                  style={{
                    width: `${progresoPorcentaje}%`
                  }}
                ></div>
              </div>

            </div>
          )}

        {/* TOP ACTIONS */}

        <div
          className={`grid grid-cols-1 ${
            modalidad === "ambas" || modalidad === "quiniela"
              ? "sm:grid-cols-3"
              : "sm:grid-cols-2"
          } gap-4`}
        >

          {(modalidad === "ambas" || modalidad === "quiniela") && (
            <button
              onClick={() => navigate("/posiciones")}
              className="flex items-center justify-center gap-2 px-5 py-3.5 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-all shadow-sm hover:shadow-md hover:-translate-y-0.5"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                />
              </svg>

              Ver Ranking General
            </button>
          )}

          <button
            onClick={() => setMostrarModal(true)}
            className="flex items-center justify-center gap-2 px-5 py-3.5 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 hover:border-slate-300 transition-all shadow-sm"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 text-slate-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>

            Reglas y Premios
          </button>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-3">

            <div className="flex-1 w-full">

              <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">
                Descargar PDF
              </label>

              <select
                value={jornadaSeleccionadaPDF}
                onChange={(e) =>
                  setJornadaSeleccionadaPDF(e.target.value)
                }
                disabled={jornadas.length === 0}
                className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-800 bg-slate-50 focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none transition-all disabled:opacity-50 font-medium"
              >
                {jornadas.length === 0 ? (
                  <option value="">
                    Sin jornadas cerradas
                  </option>
                ) : (
                  jornadas.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.nombre}
                    </option>
                  ))
                )}
              </select>

            </div>

            <button
              onClick={exportarPDF}
              disabled={
                jornadas.length === 0 || cargandoPDF
              }
              className={`w-full sm:w-auto px-5 py-2.5 rounded-lg text-sm font-bold text-white shadow-sm transition-all duration-200 flex items-center justify-center gap-2 ${
                jornadas.length > 0 && !cargandoPDF
                  ? "bg-slate-900 hover:bg-slate-800"
                  : "bg-slate-300 cursor-not-allowed"
              }`}
            >
              {cargandoPDF ? "Generando..." : "Descargar"}
            </button>

          </div>
        </div>

        {/* PARTIDOS */}

        {jornadaActiva && (
          <div className="space-y-4 mt-8">

            {partidos.length === 0 && (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-slate-500">
                No hay partidos registrados en esta jornada.
              </div>
            )}

            {partidos.map((partido, index) => {
              const estaPospuesto =
                partido.pospuesto && !partido.reactivado;

              const estaReactivado = partido.reactivado;
              const tieneResultado = !!partido.resultado;

              const fueMovido =
                partido.jornada_original &&
                partido.jornada_original !== partido.jornada_id;

              const estaDeshabilitado =
                jornadaCerrada ||
                jornadaActiva.activa !== true ||
                tieneResultado ||
                estaPospuesto;

              return (
                <div
                  key={partido.id}
                  className={`relative bg-white rounded-2xl border p-5 sm:p-6 transition-all duration-200 ${
                    estaDeshabilitado
                      ? "border-slate-200 bg-slate-50/50"
                      : "border-slate-200 shadow-sm hover:shadow-md hover:border-orange-300"
                  } ${
                    estaReactivado && !tieneResultado
                      ? "ring-2 ring-emerald-500 ring-offset-2"
                      : ""
                  }`}
                >

                  <span className="absolute -top-3 -left-3 bg-slate-900 text-white text-xs font-black w-8 h-8 rounded-full flex items-center justify-center shadow-md border-2 border-white">
                    {String(index + 1).padStart(2, "0")}
                  </span>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pl-2 sm:pl-0">

                    <h3 className="text-lg sm:text-xl font-black text-slate-900 text-center sm:text-left tracking-tight">
                      {partido.local.toUpperCase()}

                      <span className="text-slate-400 font-medium text-base mx-1">
                        vs
                      </span>

                      {partido.visitante.toUpperCase()}
                    </h3>

                    <div className="flex flex-wrap justify-center sm:justify-end gap-2">

                      {estaPospuesto && !fueMovido && (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-700 border border-orange-200">
                          ⏸️ Pospuesto
                        </span>
                      )}

                      {fueMovido && !jornadaCerrada && (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          ⚠️ Reprogramado
                        </span>
                      )}

                      {estaReactivado &&
                        !tieneResultado &&
                        !jornadaCerrada && (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 border border-emerald-200 animate-pulse">
                            ✅ Editable
                          </span>
                        )}

                      {tieneResultado && (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-700 border border-blue-200">
                          🔒 Cerrado
                        </span>
                      )}

                    </div>
                  </div>

                  {estaPospuesto && !fueMovido && (
                    <div className="bg-orange-50 border-l-4 border-orange-400 p-3 mb-4 rounded-r-lg text-sm text-orange-800 flex items-start gap-2">
                      <span className="text-lg">ℹ️</span>

                      <span>
                        Este partido fue pospuesto. No puedes hacer pronóstico hasta que sea reactivado.
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-3 pl-2 sm:pl-0">

                    {["L", "E", "V"].map((valor) => {
                      const isSelected =
                        pronosticos[partido.id] === valor;

                      const labels = {
                        L: "LOCAL",
                        E: "EMPATE",
                        V: "VISITANTE"
                      };

                      const colors = isSelected
                        ? "bg-orange-500 border-orange-500 text-white shadow-md shadow-orange-200 scale-[1.02]"
                        : "bg-white border-slate-200 text-slate-600 hover:border-orange-400 hover:bg-orange-50";

                      return (
                        <label
                          key={valor}
                          className={`relative flex flex-col items-center justify-center py-4 px-2 rounded-xl border-2 font-black text-sm cursor-pointer transition-all duration-200 ${
                            estaDeshabilitado
                              ? "opacity-60 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400"
                              : colors
                          }`}
                        >

                          <input
                            type="radio"
                            name={`partido-${partido.id}`}
                            value={valor}
                            checked={isSelected}
                            onChange={() =>
                              actualizarPronostico(
                                partido.id,
                                valor
                              )
                            }
                            disabled={estaDeshabilitado}
                            className="sr-only"
                          />

                          <span className="tracking-wider text-sm sm:text-base">
                            {labels[valor]}
                          </span>

                          {isSelected && (
                            <span className="absolute top-2 right-2 text-white">
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-5 w-5"
                                viewBox="0 0 20 20"
                                fill="currentColor"
                              >
                                <path
                                  fillRule="evenodd"
                                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 101.414 1.414l1.172 1.172 3.707-3.707a1 1 0 00-1.414-1.414L9 10.586"
                                  clipRule="evenodd"
                                />
                              </svg>
                            </span>
                          )}

                        </label>
                      );
                    })}

                  </div>
                </div>
              );
            })}

          </div>
        )}

        {/* AVISO DE CIERRE */}

        {jornadaCerrada && jornadaActiva && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center gap-3 text-red-800 font-bold mt-6">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-6 w-6 text-red-600 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>

            <span>
              La jornada ya fue cerrada. Tus pronósticos se conservan y puedes consultarlos, pero ya no se permiten modificaciones.
            </span>
          </div>
        )}

        {/* BOTÓN GUARDAR */}

        <div className="pt-6 pb-8 text-center sticky bottom-4 z-10">

          {puedeGuardar && (
            <button
              disabled={
                !puedeGuardar ||
                pronosticosCompletados === 0
              }
              onClick={guardarQuiniela}
              className={`w-full sm:w-auto flex items-center justify-center gap-3 px-10 py-4 rounded-2xl font-black text-lg shadow-lg transition-all duration-200 transform ${
                puedeGuardar && pronosticosCompletados > 0
                  ? "bg-orange-500 hover:bg-orange-600 text-white hover:shadow-orange-200 hover:-translate-y-0.5"
                  : "bg-slate-300 text-slate-500 cursor-not-allowed shadow-none"
              }`}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.5}
                  d="M5 13l4 4L19 7"
                />
              </svg>

              GUARDAR QUINIELA
            </button>
          )}

        </div>

        {/* PRONÓSTICOS ENVIADOS */}

        {quinielaGuardada.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mt-8">

            <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">

              <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <span className="text-emerald-600">✓</span>
                Pronósticos Enviados
              </h2>

              <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-bold bg-slate-900 text-white">
                {quinielaGuardada.length} / {partidosDisponibles}
              </span>

            </div>

            <div className="overflow-x-auto">

              <table className="w-full text-left border-collapse">

                <thead>
                  <tr className="bg-white text-slate-500 text-xs font-black uppercase tracking-wider border-b border-slate-200">
                    <th className="px-6 py-4">
                      Partido
                    </th>

                    <th className="px-6 py-4 text-center">
                      Tu Selección
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">

                  {quinielaGuardada.map((item) => {
                    const partido = partidos.find(
                      (p) =>
                        String(p.id) ===
                        String(item.partido_id)
                    );

                    let badgeColor =
                      "bg-slate-100 text-slate-700";

                    let badgeText = "Empate";

                    if (item.pronostico === "L") {
                      badgeColor =
                        "bg-blue-100 text-blue-700";

                      badgeText = "Local";
                    }

                    if (item.pronostico === "V") {
                      badgeColor =
                        "bg-orange-100 text-orange-700";

                      badgeText = "Visitante";
                    }

                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50 transition-colors"
                      >

                        <td className="px-6 py-4">
                          <p className="font-bold text-slate-900">
                            {partido
                              ? `${partido.local} vs ${partido.visitante}`
                              : "Partido no encontrado"}
                          </p>
                        </td>

                        <td className="px-6 py-4 text-center">
                          <span
                            className={`inline-flex items-center px-4 py-1.5 rounded-lg text-sm font-black ${badgeColor}`}
                          >
                            {badgeText}
                          </span>
                        </td>

                      </tr>
                    );
                  })}

                </tbody>
              </table>

            </div>
          </div>
        )}

      </div>

      {/* MODAL DE REGLAS */}

      {mostrarModal && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 transition-opacity"
          onClick={() => setMostrarModal(false)}
        >

          <div
            className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto relative"
            onClick={(e) => e.stopPropagation()}
          >

            <button
              onClick={() => setMostrarModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full p-2 transition-colors"
              aria-label="Cerrar"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>

            <div className="p-6 sm:p-8">

              <div className="text-center mb-8">

                <span className="text-4xl mb-2 block">
                  📜
                </span>

                <h2 className="text-2xl font-black text-slate-900">
                  Reglas, Premios y Costos
                </h2>

                <div className="h-1.5 w-20 bg-orange-500 mx-auto mt-3 rounded-full"></div>

              </div>

              <div className="space-y-6">

                <div className="bg-emerald-50 rounded-2xl p-6 border border-emerald-100">

                  <h3 className="text-lg font-black text-emerald-900 mb-4 flex items-center gap-2">
                    🏆 Pronósticos y Premios
                  </h3>

                  <ul className="space-y-3 text-emerald-800 font-medium">

                    <li className="flex items-start gap-3">
                      <span className="font-black mt-0.5 text-emerald-600">•</span>
                      <span>
                        Premio semanal de <strong>$180.00</strong>.
                      </span>
                    </li>

                    <li className="flex items-start gap-3">
                      <span className="font-black mt-0.5 text-emerald-600">•</span>
                      <span>
                        Ganador de liguilla se lleva <strong>$250.00</strong>.
                      </span>
                    </li>

                    <li className="flex items-start gap-3">
                      <span className="font-black mt-0.5 text-emerald-600">•</span>
                      <span>
                        Primer Lugar gana <strong>$3,620.00</strong>.
                      </span>
                    </li>

                    <li className="flex items-start gap-3">
                      <span className="font-black mt-0.5 text-emerald-600">•</span>
                      <span>
                        Segundo Lugar gana <strong>$1,300.00</strong>.
                      </span>
                    </li>

                    <li className="flex items-start gap-3">
                      <span className="font-black mt-0.5 text-emerald-600">•</span>
                      <span>
                        Tercer Lugar gana <strong>$550.00</strong>.
                      </span>
                    </li>

                  </ul>

                  <p className="text-xs text-emerald-700 mt-4 italic text-right border-t border-emerald-200 pt-3 font-medium">
                    *(Valores calculados sobre 32 jugadores)*
                  </p>

                </div>

                <div className="bg-slate-50 rounded-2xl p-6 border border-slate-200">

                  <h3 className="text-lg font-black text-slate-900 mb-4 flex items-center gap-2">
                    📋 Reglas del Juego
                  </h3>

                  <ul className="space-y-4 text-slate-700 font-medium">

                    <li className="flex items-start gap-3">
                      <span className="bg-orange-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-black shrink-0 mt-0.5">
                        1
                      </span>

                      <span>
                        Cada jornada el participante hará la selección de sus pronósticos: <strong>Local, Empate o Visitante</strong>.
                      </span>
                    </li>

                    <li className="flex items-start gap-3">
                      <span className="bg-orange-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-black shrink-0 mt-0.5">
                        2
                      </span>

                      <span>
                        Se llevará un <strong>ranking semanal</strong>.
                      </span>
                    </li>

                    <li className="flex items-start gap-3">
                      <span className="bg-orange-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-black shrink-0 mt-0.5">
                        3
                      </span>

                      <span>
                        Los aciertos semanales se sumarán al acumulado de pronósticos acertados.
                      </span>
                    </li>

                    <li className="flex items-start gap-3">
                      <span className="bg-orange-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-black shrink-0 mt-0.5">
                        4
                      </span>

                      <span>
                        En esta aplicación, se tiene un <strong>cronómetro para el inicio de la jornada</strong>.
                      </span>
                    </li>

                  </ul>

                </div>

              </div>

              <div className="mt-8 text-center">

                <button
                  onClick={() => setMostrarModal(false)}
                  className="w-full sm:w-auto bg-slate-900 hover:bg-slate-800 text-white font-black px-8 py-3.5 rounded-xl shadow-lg transition-all transform hover:-translate-y-0.5"
                >
                  Entendido, ¡a jugar! ⚽
                </button>

              </div>

            </div>
          </div>
        </div>
      )}

    </div>
  );
}
