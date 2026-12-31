
import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import { Link, useNavigate } from "react-router-dom";
import { obtenerHoraMexico } from "../services/horario";

export default function Survivor() {
  const navigate = useNavigate();

  const [temporadaId, setTemporadaId] = useState(null);
  const [jornadasTemporada, setJornadasTemporada] = useState([]);
  const [seleccionesTemporada, setSeleccionesTemporada] = useState([]);

  const [equiposDisponibles, setEquiposDisponibles] = useState([]);
  const [equipoSeleccionado, setEquipoSeleccionado] = useState("");
  const [jornadaActiva, setJornadaActiva] = useState(null);
  const [jornadaCerrada, setJornadaCerrada] = useState(false);
  const [historial, setHistorial] = useState([]);
  const [usoEquipos, setUsoEquipos] = useState([]);
  const [puntosTotales, setPuntosTotales] = useState(0);
  const [vidasPerdidas, setVidasPerdidas] = useState(0);
  const [todosLosPartidos, setTodosLosPartidos] = useState([]);

  const [mensajeAdvertencia, setMensajeAdvertencia] = useState("");
  const [mostrarReglas, setMostrarReglas] = useState(false);
  const [mostrarModalEliminado, setMostrarModalEliminado] = useState(false);

  const [modalidad, setModalidad] = useState(null);
  const [cargandoModalidad, setCargandoModalidad] = useState(true);
  const [guardandoModalidad, setGuardandoModalidad] = useState(false);
  const [errorModalidad, setErrorModalidad] = useState("");

  const [mostrarHistorico, setMostrarHistorico] = useState(false);
  const [cargandoHistorico, setCargandoHistorico] = useState(false);
  const [historicoTemporadas, setHistoricoTemporadas] = useState([]);
  const [errorHistorico, setErrorHistorico] = useState("");

  // =====================================================
  // VINCULACIÓN DE TELEGRAM
  // =====================================================

  const [telegramVinculado, setTelegramVinculado] = useState(false);
  const [cargandoTelegram, setCargandoTelegram] = useState(true);
  const [procesandoTelegram, setProcesandoTelegram] = useState(false);
  const [mensajeTelegram, setMensajeTelegram] = useState("");

  useEffect(() => {
    cargarDatos();
  }, []);

  const estaEliminado = vidasPerdidas >= 3;
  const vidasRestantes = Math.max(0, 3 - vidasPerdidas);

  // =====================================================
  // TELEGRAM: CONSULTAR ESTADO DE VINCULACIÓN
  // =====================================================

  const consultarEstadoTelegram = async () => {
    setCargandoTelegram(true);
    setMensajeTelegram("");

    try {
      const { data, error } = await supabase.functions.invoke(
        "telegram-link",
        {
          body: {
            action: "status",
          },
        }
      );

      if (error) {
        throw new Error(
          data?.message ||
          error.message ||
          "No se pudo consultar el estado de Telegram."
        );
      }

      if (!data?.ok) {
        throw new Error(
          data?.message ||
          data?.error ||
          "No se pudo consultar el estado de Telegram."
        );
      }

      setTelegramVinculado(!!data.vinculado);
    } catch (error) {
      console.error("Error consultando vinculación de Telegram:", error);

      setMensajeTelegram(
        error.message || "No se pudo consultar la vinculación de Telegram."
      );
    } finally {
      setCargandoTelegram(false);
    }
  };

  // =====================================================
  // TELEGRAM: GENERAR ENLACE DE VINCULACIÓN
  // =====================================================

  const vincularTelegram = async () => {
    if (procesandoTelegram) return;

    setProcesandoTelegram(true);
    setMensajeTelegram("");

    // Se abre inmediatamente para evitar que el navegador
    // bloquee la ventana emergente.
    const ventana = window.open("about:blank", "_blank");

    try {
      const { data, error } = await supabase.functions.invoke(
        "telegram-link",
        {
          body: {
            action: "create",
          },
        }
      );

      if (error) {
        throw new Error(
          data?.message ||
          error.message ||
          "No se pudo generar el enlace de Telegram."
        );
      }

      if (!data?.ok) {
        throw new Error(
          data?.message ||
          data?.error ||
          "No se pudo generar el enlace de Telegram."
        );
      }

      // Si ya estaba vinculado, no se genera otro enlace.
      if (data.vinculado) {
        setTelegramVinculado(true);

        if (ventana) {
          ventana.close();
        }

        alert(
          data.mensaje ||
          "Tu cuenta de Telegram ya está vinculada."
        );

        return;
      }

      if (!data.enlace) {
        throw new Error(
          "No se recibió el enlace de vinculación de Telegram."
        );
      }

      if (ventana) {
        ventana.location.href = data.enlace;
      } else {
        window.location.href = data.enlace;
      }
    } catch (error) {
      if (ventana && !ventana.closed) {
        ventana.close();
      }

      console.error("Error vinculando Telegram:", error);

      setMensajeTelegram(
        error.message || "No se pudo iniciar la vinculación de Telegram."
      );

      alert(
        error.message || "No se pudo iniciar la vinculación de Telegram."
      );
    } finally {
      setProcesandoTelegram(false);
    }
  };

  // =====================================================
  // TELEGRAM: DESVINCULAR CUENTA
  // =====================================================

  const desvincularTelegram = async () => {
    if (procesandoTelegram) return;

    const confirmar = window.confirm(
      "¿Estás seguro de que deseas desvincular tu cuenta de Telegram? Podrás vincular otra cuenta posteriormente."
    );

    if (!confirmar) return;

    setProcesandoTelegram(true);
    setMensajeTelegram("");

    try {
      const { data, error } = await supabase.functions.invoke(
        "telegram-link",
        {
          body: {
            action: "unlink",
          },
        }
      );

      if (error) {
        throw new Error(
          data?.message ||
          error.message ||
          "No se pudo desvincular Telegram."
        );
      }

      if (!data?.ok) {
        throw new Error(
          data?.message ||
          data?.error ||
          "No se pudo desvincular Telegram."
        );
      }

      setTelegramVinculado(false);

      alert(
        data.mensaje ||
        "Tu cuenta de Telegram fue desvinculada correctamente."
      );
    } catch (error) {
      console.error("Error desvinculando Telegram:", error);

      setMensajeTelegram(
        error.message || "No se pudo desvincular Telegram."
      );

      alert(
        error.message || "No se pudo desvincular Telegram."
      );
    } finally {
      setProcesandoTelegram(false);
    }
  };

  // =====================================================
  // CONSULTAR TELEGRAM CUANDO EL USUARIO TIENE MODALIDAD
  // =====================================================

  useEffect(() => {
    if (modalidad === "survivor" || modalidad === "ambas") {
      consultarEstadoTelegram();
    } else {
      setCargandoTelegram(false);
    }
  }, [modalidad]);

  // =====================================================
  // ACTUALIZAR AUTOMÁTICAMENTE EL ESTADO DE LA JORNADA
  // =====================================================

  useEffect(() => {
    if (!jornadaActiva) {
      setJornadaCerrada(false);
      return;
    }

    let cancelado = false;

    const verificarCierre = async () => {
      try {
        if (jornadaActiva.activa !== true) {
          if (!cancelado) setJornadaCerrada(true);
          return;
        }

        if (!jornadaActiva.fecha_limite) {
          if (!cancelado) setJornadaCerrada(false);
          return;
        }

        const horaMexico = await obtenerHoraMexico();
        const cerrada =
          horaMexico >= new Date(jornadaActiva.fecha_limite);

        if (!cancelado) {
          setJornadaCerrada(cerrada);
        }
      } catch (error) {
        console.error("Error al verificar cierre de jornada:", error);
      }
    };

    verificarCierre();

    const intervalo = setInterval(verificarCierre, 30000);

    return () => {
      cancelado = true;
      clearInterval(intervalo);
    };
  }, [jornadaActiva]);

  // =====================================================
  // CONTROL DEL MODAL DE ELIMINACIÓN
  // =====================================================

  useEffect(() => {
    if (estaEliminado) {
      setMostrarModalEliminado(true);
    } else {
      setMostrarModalEliminado(false);
    }
  }, [estaEliminado]);

  // =====================================================
  // CARGAR USUARIO, TEMPORADA ACTIVA Y MODALIDAD
  // =====================================================

  const cargarModalidad = async () => {
    setCargandoModalidad(true);
    setErrorModalidad("");

    try {
      const {
        data: { user },
        error: errorUsuario,
      } = await supabase.auth.getUser();

      if (errorUsuario || !user) {
        navigate("/login", { replace: true });
        return null;
      }

      const { data: temporadas, error: errorTemporadas } =
        await supabase
          .from("temporadas")
          .select("id")
          .eq("activa", true);

      if (errorTemporadas) {
        throw new Error("No se pudo consultar la temporada activa.");
      }

      if (!temporadas || temporadas.length !== 1) {
        throw new Error(
          "No existe exactamente una temporada activa. Contacta al administrador."
        );
      }

      const idTemporada = temporadas[0].id;

      setTemporadaId(idTemporada);

      const { data: participacion, error: errorParticipacion } =
        await supabase
          .from("participacion_temporada")
          .select("modalidad")
          .eq("temporada_id", idTemporada)
          .eq("usuario_id", user.id)
          .maybeSingle();

      if (errorParticipacion) {
        throw new Error("No se pudo consultar tu modalidad.");
      }

      const modalidadActual = participacion?.modalidad || null;

      setModalidad(modalidadActual);

      if (modalidadActual === "quiniela") {
        navigate("/quiniela", { replace: true });
      }

      return {
        user,
        temporadaId: idTemporada,
        modalidad: modalidadActual,
      };
    } catch (error) {
      console.error("Error al cargar modalidad:", error);
      setErrorModalidad(error.message);
      return null;
    } finally {
      setCargandoModalidad(false);
    }
  };

  // =====================================================
  // CARGA GENERAL
  // =====================================================

  const cargarDatos = async () => {
    const contexto = await cargarModalidad();

    if (!contexto) return;

    await cargarDatosSurvivor(
      contexto.temporadaId,
      contexto.user
    );
  };

  // =====================================================
  // CARGAR DATOS DE LA TEMPORADA ACTIVA
  // =====================================================

  const cargarDatosSurvivor = async (
    idTemporada = temporadaId,
    usuario = null
  ) => {
    try {
      if (!idTemporada) {
        throw new Error("No se identificó la temporada activa.");
      }

      let user = usuario;

      if (!user) {
        const {
          data: { user: usuarioActual },
          error: errorUsuario,
        } = await supabase.auth.getUser();

        if (errorUsuario || !usuarioActual) {
          throw new Error("No se pudo identificar al usuario.");
        }

        user = usuarioActual;
      }

      const { data: jornadas, error: errorJornadas } = await supabase
        .from("jornadas")
        .select("*")
        .eq("temporada_id", idTemporada)
        .order("id", { ascending: true });

      if (errorJornadas) {
        throw new Error("No se pudieron cargar las jornadas de la temporada.");
      }

      const jornadasActuales = jornadas || [];

      setJornadasTemporada(jornadasActuales);

      const jornadasActivas = jornadasActuales.filter(
        (j) => j.activa === true
      );

      if (jornadasActivas.length > 1) {
        throw new Error(
          "Hay más de una jornada activa en esta temporada. Contacta al administrador."
        );
      }

      const ultimaJornada =
        jornadasActuales.length > 0
          ? jornadasActuales[jornadasActuales.length - 1]
          : null;

      const jornada = jornadasActivas[0] || ultimaJornada;

      setJornadaActiva(jornada);

      if (jornada) {
        if (jornada.activa !== true) {
          setJornadaCerrada(true);
        } else if (jornada.fecha_limite) {
          const horaMexico = await obtenerHoraMexico();

          setJornadaCerrada(
            horaMexico >= new Date(jornada.fecha_limite)
          );
        } else {
          setJornadaCerrada(false);
        }
      } else {
        setJornadaCerrada(false);
      }

      const idsJornadas = jornadasActuales.map((j) => j.id);

      let partidosData = [];

      if (idsJornadas.length > 0) {
        const { data, error } = await supabase
          .from("partidos")
          .select("id, jornada_id, local, visitante, pospuesto, resultado")
          .in("jornada_id", idsJornadas);

        if (error) {
          const { data: fallbackData, error: fallbackError } =
            await supabase
              .from("partidos")
              .select("id, jornada_id, local, visitante, resultado")
              .in("jornada_id", idsJornadas);

          if (fallbackError) {
            throw new Error("No se pudieron cargar los partidos.");
          }

          partidosData = (fallbackData || []).map((p) => ({
            ...p,
            pospuesto: false,
          }));
        } else {
          partidosData = data || [];
        }
      }

      setTodosLosPartidos(partidosData);

      let seleccionesData = [];

      if (idsJornadas.length > 0) {
        const { data, error } = await supabase
          .from("survivor")
          .select("*")
          .eq("usuario_id", user.id)
          .in("jornada_id", idsJornadas)
          .order("jornada_id", { ascending: true });

        if (error) {
          throw new Error("No se pudieron cargar tus selecciones.");
        }

        seleccionesData = data || [];
      }

      setSeleccionesTemporada(seleccionesData);

      if (jornada) {
        await cargarEquiposDisponibles(jornada, partidosData);

        await cargarSeleccionActual(
          jornada,
          partidosData,
          seleccionesData
        );
      } else {
        setEquiposDisponibles([]);
        setEquipoSeleccionado("");
        setMensajeAdvertencia("");
      }

      cargarUsoEquipos(seleccionesData);

      await cargarHistorial(
        partidosData,
        jornadasActuales,
        seleccionesData
      );
    } catch (error) {
      console.error("Error al cargar Survivor:", error);
      setErrorModalidad(error.message);
    }
  };

  // =====================================================
  // CAMBIAR MODALIDAD
  // =====================================================

  const cambiarModalidad = async (nuevaModalidad) => {
    if (guardandoModalidad) return;

    if (!["ambas", "quiniela", "survivor"].includes(nuevaModalidad)) {
      alert("Modalidad no válida.");
      return;
    }

    if (nuevaModalidad === modalidad) return;

    if (!jornadaActiva || jornadaActiva.activa !== true || jornadaCerrada) {
      alert("La jornada ya está cerrada. No puedes cambiar tu modalidad.");
      return;
    }

    if (!jornadaActiva.fecha_limite) {
      alert(
        "No se encontró una jornada activa con fecha límite. Contacta al administrador."
      );
      return;
    }

    const horaMexico = await obtenerHoraMexico();
    const fechaLimite = new Date(jornadaActiva.fecha_limite);

    if (horaMexico >= fechaLimite) {
      alert("Ya terminó el plazo para cambiar tu modalidad.");
      setJornadaCerrada(true);
      return;
    }

    let mensaje = "¿Confirmas el cambio de modalidad?";

    if (
      (modalidad === "ambas" || modalidad === "quiniela") &&
      nuevaModalidad === "survivor"
    ) {
      mensaje =
        "Al cambiar a Solo Survivor, se eliminarán tus pronósticos de Quiniela de la jornada activa. Tu historial de jornadas anteriores se conservará. ¿Deseas continuar?";
    } else if (
      (modalidad === "ambas" || modalidad === "survivor") &&
      nuevaModalidad === "quiniela"
    ) {
      mensaje =
        "Al cambiar a Solo Quiniela, se eliminará tu selección Survivor de la jornada activa. Tu historial de jornadas anteriores se conservará. ¿Deseas continuar?";
    } else if (modalidad === null) {
      mensaje =
        "¿Confirmas esta modalidad para la temporada activa?";
    }

    if (!window.confirm(mensaje)) return;

    setGuardandoModalidad(true);

    try {
      const {
        data: { session },
        error: errorSesion,
      } = await supabase.auth.getSession();

      if (errorSesion || !session) {
        throw new Error("Tu sesión expiró. Inicia sesión nuevamente.");
      }

      const { data, error } = await supabase.functions.invoke(
        "clever-action",
        {
          body: {
            action: "choose_modality",
            modalidad: nuevaModalidad,
          },
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      );

      if (error) {
        throw new Error(
          data?.message ||
          error.message ||
          "No se pudo cambiar la modalidad."
        );
      }

      if (!data?.success) {
        throw new Error(
          data?.message || "No se pudo actualizar la modalidad."
        );
      }

      const modalidadActualizada =
        data?.data?.modalidad || nuevaModalidad;

      setModalidad(modalidadActualizada);

      alert("Modalidad actualizada correctamente.");

      if (
        modalidadActualizada === "quiniela" ||
        modalidadActualizada === "ambas"
      ) {
        navigate("/quiniela", { replace: true });
        return;
      }

      await cargarDatosSurvivor(temporadaId);
    } catch (error) {
      console.error("Error al cambiar modalidad:", error);
      alert(error.message || "Ocurrió un error al cambiar la modalidad.");
    } finally {
      setGuardandoModalidad(false);
    }
  };

  // =====================================================
  // EQUIPOS DISPONIBLES
  // =====================================================

  const cargarEquiposDisponibles = async (jornada, partidos) => {
    if (!jornada) {
      setEquiposDisponibles([]);
      return;
    }

    const partidosJornada = partidos.filter(
      (p) => String(p.jornada_id) === String(jornada.id)
    );

    const opciones = [];

    partidosJornada.forEach((p) => {
      if (p.pospuesto !== true && p.local && p.visitante) {
        opciones.push({
          nombre: p.local,
          rival: p.visitante,
        });

        opciones.push({
          nombre: p.visitante,
          rival: p.local,
        });
      }
    });

    const unicos = [];
    const vistos = new Set();

    opciones.forEach((op) => {
      const claveUnica =
        `${op.nombre.trim().toLowerCase()}_vs_${op.rival.trim().toLowerCase()}`;

      if (!vistos.has(claveUnica)) {
        vistos.add(claveUnica);
        unicos.push(op);
      }
    });

    unicos.sort((a, b) => a.nombre.localeCompare(b.nombre));

    setEquiposDisponibles(unicos);
  };

  // =====================================================
  // SELECCIÓN ACTUAL
  // =====================================================

  const cargarSeleccionActual = async (
    jornada,
    partidos,
    selecciones = seleccionesTemporada
  ) => {
    if (!jornada) return;

    const seleccion = selecciones.find(
      (s) => String(s.jornada_id) === String(jornada.id)
    );

    if (seleccion) {
      let nombreEquipo = seleccion.equipo;
      let nombreRival = null;

      if (seleccion.equipo.includes(" (vs ")) {
        const partes = seleccion.equipo.split(" (vs ");
        nombreEquipo = partes[0].trim();
        nombreRival = partes[1].replace(")", "").trim();
      }

      const partidoDeMiSeleccion = partidos.find((p) => {
        const matchJornada =
          String(p.jornada_id) === String(jornada.id);

        const local = (p.local || "").trim().toLowerCase();
        const visitante = (p.visitante || "").trim().toLowerCase();

        const matchEquipo =
          local === nombreEquipo.trim().toLowerCase() ||
          visitante === nombreEquipo.trim().toLowerCase();

        if (nombreRival) {
          const rivalNormalizado = nombreRival.trim().toLowerCase();

          const matchRival =
            local === rivalNormalizado ||
            visitante === rivalNormalizado;

          return matchJornada && matchEquipo && matchRival;
        }

        return matchJornada && matchEquipo;
      });

      if (partidoDeMiSeleccion?.pospuesto === true) {
        setEquipoSeleccionado("");

        setMensajeAdvertencia(
          `⚠️ Tu selección anterior (${seleccion.equipo}) fue pospuesta. Por favor elige un nuevo equipo.`
        );
      } else {
        setEquipoSeleccionado(seleccion.equipo);
        setMensajeAdvertencia("");
      }
    } else {
      setEquipoSeleccionado("");
      setMensajeAdvertencia("");
    }
  };

  // =====================================================
  // USO DE EQUIPOS: SOLO TEMPORADA ACTIVA
  // =====================================================

  const cargarUsoEquipos = (selecciones = seleccionesTemporada) => {
    const usoDetallado = {};

    selecciones.forEach((sel) => {
      if (!sel.equipo) return;

      let nombreEquipo = sel.equipo;

      if (nombreEquipo.includes(" (vs ")) {
        nombreEquipo = nombreEquipo.split(" (vs ")[0].trim();
      } else {
        nombreEquipo = nombreEquipo.trim();
      }

      const clave = nombreEquipo.toLowerCase();

      if (!usoDetallado[clave]) {
        usoDetallado[clave] = {
          nombre: nombreEquipo,
          usos: 0,
        };
      }

      usoDetallado[clave].usos += 1;
    });

    const resultado = Object.values(usoDetallado).map((item) => ({
      detalle: item.nombre,
      usos: item.usos,
    }));

    resultado.sort((a, b) => b.usos - a.usos);

    setUsoEquipos(resultado);
  };

  // =====================================================
  // HISTORIAL DE LA TEMPORADA ACTIVA
  // =====================================================

  const cargarHistorial = async (
    partidos = todosLosPartidos,
    jornadas = jornadasTemporada,
    selecciones = seleccionesTemporada
  ) => {
    const horaMexico = await obtenerHoraMexico();

    let total = 0;
    let vidas = 0;

    const procesado = jornadas.map((jornada) => {
      const esPasadaYCerrada = jornada.fecha_limite
        ? horaMexico >= new Date(jornada.fecha_limite)
        : jornada.activa !== true;

      const seleccion = selecciones.find(
        (s) => String(s.jornada_id) === String(jornada.id)
      );

      if (!seleccion && esPasadaYCerrada) {
        vidas++;

        return {
          id: `jornada-${jornada.id}`,
          nombreJornada: jornada.nombre || `Jornada ${jornada.id}`,
          equipo: "Sin selección",
          resultado: "❌ Perdió (Sin selección)",
          puntos: 0,
        };
      }

      if (!seleccion) {
        return {
          id: `jornada-${jornada.id}`,
          nombreJornada: jornada.nombre || `Jornada ${jornada.id}`,
          equipo: "Sin selección",
          resultado: "Pendiente",
          puntos: 0,
        };
      }

      let nombreEquipoLimpio = seleccion.equipo;
      let nombreRival = null;

      if (seleccion.equipo.includes(" (vs ")) {
        const partes = seleccion.equipo.split(" (vs ");
        nombreEquipoLimpio = partes[0].trim().toLowerCase();
        nombreRival = partes[1].replace(")", "").trim().toLowerCase();
      } else {
        nombreEquipoLimpio = seleccion.equipo.trim().toLowerCase();
      }

      const partido = partidos.find((p) => {
        const matchJornada =
          String(p.jornada_id) === String(jornada.id);

        const local = (p.local || "").trim().toLowerCase();
        const visitante = (p.visitante || "").trim().toLowerCase();

        const matchEquipo =
          local === nombreEquipoLimpio ||
          visitante === nombreEquipoLimpio;

        if (nombreRival) {
          const matchRival =
            local === nombreRival ||
            visitante === nombreRival;

          return matchJornada && matchEquipo && matchRival;
        }

        return matchJornada && matchEquipo;
      });

      let puntos = 0;
      let resultado = "Pendiente";
      let nombreEquipoConRival = seleccion.equipo;

      if (partido) {
        const rival =
          (partido.local || "").trim().toLowerCase() === nombreEquipoLimpio
            ? partido.visitante
            : partido.local;

        const equipoOriginal = seleccion.equipo.includes(" (vs ")
          ? seleccion.equipo.split(" (vs ")[0].trim()
          : seleccion.equipo;

        nombreEquipoConRival = `${equipoOriginal} (vs ${rival})`;

        if (partido.pospuesto === true) {
          resultado = "⏸️ Pospuesto";
          puntos = 0;
        } else if (partido.resultado) {
          const res = partido.resultado.toUpperCase();

          const esLocal =
            (partido.local || "").trim().toLowerCase() === nombreEquipoLimpio;

          if (esLocal) {
            if (res === "L") {
              puntos = 3;
              resultado = "✅ Ganó";
            } else if (res === "E") {
              puntos = 1;
              resultado = "🤝 Empató";
            } else if (res === "V") {
              puntos = 0;
              resultado = "❌ Perdió";
            }
          } else {
            if (res === "V") {
              puntos = 3;
              resultado = "✅ Ganó";
            } else if (res === "E") {
              puntos = 1;
              resultado = "🤝 Empató";
            } else if (res === "L") {
              puntos = 0;
              resultado = "❌ Perdió";
            }
          }
        }
      }

      total += puntos;

      if (resultado.includes("Perdió")) {
        vidas++;
      }

      return {
        ...seleccion,
        id: seleccion.id || `seleccion-${jornada.id}`,
        nombreJornada: jornada.nombre || `Jornada ${jornada.id}`,
        equipo: nombreEquipoConRival,
        puntos,
        resultado,
      };
    });

    setHistorial(procesado);
    setPuntosTotales(total);
    setVidasPerdidas(vidas);
  };

  // =====================================================
  // HISTÓRICO DE TODAS LAS TEMPORADAS ANTERIORES
  // =====================================================

  const cargarHistoricoCompleto = async () => {
    setCargandoHistorico(true);
    setErrorHistorico("");
    setHistoricoTemporadas([]);

    try {
      const {
        data: { user },
        error: errorUsuario,
      } = await supabase.auth.getUser();

      if (errorUsuario || !user) {
        throw new Error("No se pudo identificar tu usuario. Inicia sesión nuevamente.");
      }

      if (!temporadaId) {
        throw new Error("No se identificó la temporada activa.");
      }

      const { data: jornadasAnteriores, error: errorJornadas } =
        await supabase
          .from("jornadas")
          .select("*")
          .neq("temporada_id", temporadaId)
          .order("id", { ascending: true });

      if (errorJornadas) {
        throw new Error("No se pudieron consultar las temporadas anteriores.");
      }

      const jornadas = jornadasAnteriores || [];

      if (jornadas.length === 0) {
        setHistoricoTemporadas([]);
        return;
      }

      const idsJornadas = jornadas.map((j) => j.id);

      const { data: seleccionesUsuario, error: errorSelecciones } =
        await supabase
          .from("survivor")
          .select("*")
          .eq("usuario_id", user.id)
          .in("jornada_id", idsJornadas);

      if (errorSelecciones) {
        throw new Error("No se pudieron consultar tus selecciones anteriores.");
      }

      const selecciones = seleccionesUsuario || [];

      const { data: partidosData, error: errorPartidos } =
        await supabase
          .from("partidos")
          .select("id, jornada_id, local, visitante, pospuesto, resultado")
          .in("jornada_id", idsJornadas);

      let partidos = partidosData || [];

      if (errorPartidos) {
        const { data: partidosAlternativos, error: errorAlternativo } =
          await supabase
            .from("partidos")
            .select("id, jornada_id, local, visitante, resultado")
            .in("jornada_id", idsJornadas);

        if (errorAlternativo) {
          throw new Error("No se pudieron consultar los partidos históricos.");
        }

        partidos = (partidosAlternativos || []).map((p) => ({
          ...p,
          pospuesto: false,
        }));
      }

      const idsTemporadas = [
        ...new Set(jornadas.map((j) => j.temporada_id)),
      ];

      const { data: temporadasData, error: errorTemporadas } =
        await supabase
          .from("temporadas")
          .select("*")
          .in("id", idsTemporadas);

      if (errorTemporadas) {
        throw new Error("No se pudieron consultar los nombres de las temporadas.");
      }

      const temporadas = temporadasData || [];
      const horaMexico = await obtenerHoraMexico();

      const temporadasProcesadas = temporadas.map((temporada) => {
        const jornadasDeTemporada = jornadas
          .filter(
            (j) => String(j.temporada_id) === String(temporada.id)
          )
          .sort((a, b) => Number(a.id) - Number(b.id));

        let puntosTemporada = 0;
        let vidasTemporada = 0;

        const historialTemporada = jornadasDeTemporada.map((jornada) => {
          const seleccion = selecciones.find(
            (s) => String(s.jornada_id) === String(jornada.id)
          );

          const esJornadaCerrada = jornada.fecha_limite
            ? horaMexico >= new Date(jornada.fecha_limite)
            : jornada.activa !== true;

          if (!seleccion && esJornadaCerrada) {
            vidasTemporada++;

            return {
              id: `historico-${jornada.id}`,
              nombreJornada: jornada.nombre || `Jornada ${jornada.id}`,
              equipo: "Sin selección",
              resultado: "❌ Perdió (Sin selección)",
              puntos: 0,
            };
          }

          if (!seleccion) {
            return {
              id: `historico-${jornada.id}`,
              nombreJornada: jornada.nombre || `Jornada ${jornada.id}`,
              equipo: "Sin selección",
              resultado: "Pendiente",
              puntos: 0,
            };
          }

          let nombreEquipo = seleccion.equipo || "";
          let nombreRival = null;

          if (nombreEquipo.includes(" (vs ")) {
            const partes = nombreEquipo.split(" (vs ");
            nombreEquipo = partes[0].trim();
            nombreRival = partes[1].replace(")", "").trim();
          }

          const equipoNormalizado = nombreEquipo.trim().toLowerCase();
          const rivalNormalizado = nombreRival?.trim().toLowerCase();

          const partido = partidos.find((p) => {
            if (String(p.jornada_id) !== String(jornada.id)) {
              return false;
            }

            const local = (p.local || "").trim().toLowerCase();
            const visitante = (p.visitante || "").trim().toLowerCase();

            const participaEquipo =
              local === equipoNormalizado ||
              visitante === equipoNormalizado;

            if (!participaEquipo) return false;

            if (rivalNormalizado) {
              return (
                (local === equipoNormalizado &&
                  visitante === rivalNormalizado) ||
                (visitante === equipoNormalizado &&
                  local === rivalNormalizado)
              );
            }

            return true;
          });

          let puntos = 0;
          let resultado = "Pendiente";
          let equipoConRival = seleccion.equipo;

          if (partido) {
            const equipoEsLocal =
              (partido.local || "").trim().toLowerCase() === equipoNormalizado;

            const rival = equipoEsLocal
              ? partido.visitante
              : partido.local;

            equipoConRival = `${nombreEquipo} (vs ${rival})`;

            if (partido.pospuesto === true) {
              resultado = "⏸️ Pospuesto";
            } else if (partido.resultado) {
              const res = partido.resultado.toUpperCase();

              if (equipoEsLocal) {
                if (res === "L") {
                  puntos = 3;
                  resultado = "✅ Ganó";
                } else if (res === "E") {
                  puntos = 1;
                  resultado = "🤝 Empató";
                } else if (res === "V") {
                  resultado = "❌ Perdió";
                }
              } else {
                if (res === "V") {
                  puntos = 3;
                  resultado = "✅ Ganó";
                } else if (res === "E") {
                  puntos = 1;
                  resultado = "🤝 Empató";
                } else if (res === "L") {
                  resultado = "❌ Perdió";
                }
              }
            }
          }

          puntosTemporada += puntos;

          if (resultado.includes("Perdió")) {
            vidasTemporada++;
          }

          return {
            ...seleccion,
            id: seleccion.id || `historico-${jornada.id}`,
            nombreJornada: jornada.nombre || `Jornada ${jornada.id}`,
            equipo: equipoConRival,
            resultado,
            puntos,
          };
        });

        const nombreTemporada =
          temporada.nombre ||
          temporada.temporada ||
          temporada.titulo ||
          temporada.descripcion ||
          `Temporada ${temporada.id}`;

        return {
          id: temporada.id,
          nombre: nombreTemporada,
          puntos: puntosTemporada,
          vidasPerdidas: vidasTemporada,
          vidasRestantes: Math.max(0, 3 - vidasTemporada),
          eliminado: vidasTemporada >= 3,
          historial: historialTemporada,
        };
      });

      temporadasProcesadas.sort(
        (a, b) => Number(b.id) - Number(a.id)
      );

      setHistoricoTemporadas(temporadasProcesadas);
    } catch (error) {
      console.error("Error al cargar histórico:", error);
      setErrorHistorico(error.message || "No se pudo cargar el histórico.");
    } finally {
      setCargandoHistorico(false);
    }
  };

  const abrirHistorico = async () => {
    setMostrarHistorico(true);
    await cargarHistoricoCompleto();
  };

  // =====================================================
  // GUARDAR SELECCIÓN
  // =====================================================

  const guardarSeleccion = async () => {
    if (!jornadaActiva || !temporadaId) {
      alert("No se encontró una jornada activa.");
      return;
    }

    if (jornadaActiva.activa !== true || jornadaCerrada) {
      alert("La jornada ya está cerrada. No puedes modificar tu selección.");
      return;
    }

    if (!["survivor", "ambas"].includes(modalidad)) {
      alert("No tienes habilitada la modalidad Survivor.");
      return;
    }

    if (
      String(jornadaActiva.temporada_id) !== String(temporadaId)
    ) {
      alert("La jornada no pertenece a la temporada activa.");
      return;
    }

    if (!jornadaActiva.fecha_limite) {
      alert("La jornada no tiene una fecha límite configurada.");
      return;
    }

    const horaMexico = await obtenerHoraMexico();
    const fechaLimite = new Date(jornadaActiva.fecha_limite);

    if (
      jornadaActiva.activa !== true ||
      horaMexico >= fechaLimite
    ) {
      alert("La jornada ya fue cerrada.");
      setJornadaCerrada(true);
      return;
    }

    if (!equipoSeleccionado) {
      alert("Selecciona un equipo.");
      return;
    }

    const {
      data: { user },
      error: errorUsuario,
    } = await supabase.auth.getUser();

    if (errorUsuario || !user) {
      alert("Tu sesión expiró. Inicia sesión nuevamente.");
      navigate("/login", { replace: true });
      return;
    }

    let nombreEquipo;
    let nombreRival;

    if (equipoSeleccionado.includes(" (vs ")) {
      const partes = equipoSeleccionado.split(" (vs ");
      nombreEquipo = partes[0].trim();
      nombreRival = partes[1].replace(")", "").trim();
    } else {
      nombreEquipo = equipoSeleccionado;

      const partido = todosLosPartidos.find(
        (p) =>
          String(p.jornada_id) === String(jornadaActiva.id) &&
          (
            p.local.trim().toLowerCase() === nombreEquipo.trim().toLowerCase() ||
            p.visitante.trim().toLowerCase() === nombreEquipo.trim().toLowerCase()
          )
      );

      if (partido) {
        nombreRival =
          partido.local.trim().toLowerCase() === nombreEquipo.trim().toLowerCase()
            ? partido.visitante
            : partido.local;
      }
    }

    if (!nombreRival) {
      alert("No se pudo identificar el rival del equipo seleccionado.");
      return;
    }

    const valorAGuardar = `${nombreEquipo} (vs ${nombreRival})`;

    const seleccionesAnteriores = seleccionesTemporada.filter(
      (s) => String(s.jornada_id) !== String(jornadaActiva.id)
    );

    const usosActuales = seleccionesAnteriores.filter((s) => {
      const nombre = s.equipo.includes(" (vs ")
        ? s.equipo.split(" (vs ")[0].trim()
        : s.equipo.trim();

      return nombre.toLowerCase() === nombreEquipo.toLowerCase();
    }).length;

    if (usosActuales >= 3) {
      alert(
        `Ya no puedes seleccionar a ${nombreEquipo}. Máximo 3 usos permitidos en esta temporada.`
      );
      return;
    }

    const { error: errorEliminar } = await supabase
      .from("survivor")
      .delete()
      .eq("usuario_id", user.id)
      .eq("jornada_id", jornadaActiva.id);

    if (errorEliminar) {
      alert(errorEliminar.message);
      return;
    }

    const { error } = await supabase.from("survivor").insert({
      usuario_id: user.id,
      usuario: user.email,
      jornada_id: jornadaActiva.id,
      equipo: valorAGuardar,
    });

    if (error) {
      alert(error.message);
      return;
    }

    alert(`Selección guardada: ${valorAGuardar}`);

    setMensajeAdvertencia("");

    await cargarDatosSurvivor(temporadaId, user);
  };

  // =====================================================
  // FILA DE HISTORIAL
  // =====================================================

  const renderFilaHistorial = (item, index) => {
    let statusColor =
      "bg-slate-100 text-slate-600 border-slate-200";

    let statusIcon = "⏳";

    if (item.resultado.includes("Ganó")) {
      statusColor =
        "bg-emerald-50 text-emerald-700 border-emerald-200";
      statusIcon = "✅";
    } else if (item.resultado.includes("Empató")) {
      statusColor =
        "bg-amber-50 text-amber-700 border-amber-200";
      statusIcon = "🤝";
    } else if (
      item.resultado.includes("Perdió") ||
      item.resultado.includes("No elegible")
    ) {
      statusColor =
        "bg-red-50 text-red-700 border-red-200";
      statusIcon = "❌";
    } else if (item.resultado.includes("Pospuesto")) {
      statusColor =
        "bg-blue-50 text-blue-700 border-blue-200";
      statusIcon = "⏸️";
    }

    return (
      <div
        key={item.id}
        className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition gap-3"
      >
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-center justify-center w-12 h-12 rounded-full bg-white border border-slate-200 text-slate-500 font-bold text-[10px] text-center leading-tight shadow-sm uppercase">
            Jor<br />{index + 1}
          </div>

          <div>
            <p className="font-bold text-slate-800">
              {item.nombreJornada}
            </p>
            <p className="text-sm text-slate-600">
              {item.equipo}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 sm:gap-6 pl-16 sm:pl-0">
          <span
            className={`px-3 py-1.5 rounded-lg text-sm font-bold border flex items-center gap-1.5 whitespace-nowrap ${statusColor}`}
          >
            {statusIcon}{" "}
            {item.resultado.replace(
              /✅ |❌ |🤝 |⏸️ /g,
              ""
            )}
          </span>

          <div className="text-center min-w-[3rem]">
            <span className="block text-[10px] text-slate-400 font-bold uppercase tracking-wider">
              Pts
            </span>

            <span
              className={`text-xl font-extrabold ${
                item.puntos > 0
                  ? "text-emerald-600"
                  : "text-slate-400"
              }`}
            >
              +{item.puntos}
            </span>
          </div>
        </div>
      </div>
    );
  };

  // =====================================================
  // PANTALLA DE CARGA
  // =====================================================

  if (cargandoModalidad) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <p className="text-xl font-bold text-slate-700">
            Cargando tu participación...
          </p>
        </div>
      </div>
    );
  }

  // =====================================================
  // ERROR DE CARGA
  // =====================================================

  if (errorModalidad && !modalidad) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white max-w-xl w-full rounded-2xl shadow-lg border border-red-200 p-6 text-center">
          <h1 className="text-2xl font-extrabold text-slate-900 mb-3">
            No se pudo cargar Survivor
          </h1>

          <p className="text-red-700 mb-5">{errorModalidad}</p>

          <button
            onClick={() => window.location.reload()}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-6 py-3 rounded-xl"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  // =====================================================
  // PRIMERA ELECCIÓN DE MODALIDAD
  // =====================================================

  if (!modalidad) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white max-w-xl w-full rounded-2xl shadow-lg border border-slate-200 p-6 md:p-8">
          <h1 className="text-3xl font-extrabold text-slate-900 text-center mb-2">
            🦖 Survivor Liga MX
          </h1>

          <p className="text-slate-600 text-center mb-6">
            Antes de comenzar, elige cómo deseas participar esta temporada.
          </p>

          {(!jornadaActiva ||
            jornadaActiva.activa !== true ||
            jornadaCerrada) && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-4 mb-5">
              {jornadaActiva
                ? "La jornada está cerrada. No es posible registrar o cambiar tu modalidad."
                : "No hay una jornada activa en esta temporada. No es posible registrar tu modalidad hasta que el administrador active una jornada."}
            </div>
          )}

          <div className="space-y-3">
            <button
              disabled={
                guardandoModalidad ||
                !jornadaActiva ||
                jornadaActiva.activa !== true ||
                jornadaCerrada ||
                !!errorModalidad
              }
              onClick={() => cambiarModalidad("ambas")}
              className="w-full text-left border-2 border-indigo-200 hover:border-indigo-500 hover:bg-indigo-50 rounded-xl p-5 transition disabled:opacity-50"
            >
              <span className="block text-lg font-bold text-slate-800">
                Ambas modalidades
              </span>
              <span className="text-sm text-slate-600">
                Participarás en Quiniela y Survivor.
              </span>
            </button>

            <button
              disabled={
                guardandoModalidad ||
                !jornadaActiva ||
                jornadaActiva.activa !== true ||
                jornadaCerrada ||
                !!errorModalidad
              }
              onClick={() => cambiarModalidad("quiniela")}
              className="w-full text-left border-2 border-emerald-200 hover:border-emerald-500 hover:bg-emerald-50 rounded-xl p-5 transition disabled:opacity-50"
            >
              <span className="block text-lg font-bold text-slate-800">
                Solo Quiniela
              </span>
              <span className="text-sm text-slate-600">
                Participarás únicamente en Quiniela.
              </span>
            </button>

            <button
              disabled={
                guardandoModalidad ||
                !jornadaActiva ||
                jornadaActiva.activa !== true ||
                jornadaCerrada ||
                !!errorModalidad
              }
              onClick={() => cambiarModalidad("survivor")}
              className="w-full text-left border-2 border-amber-200 hover:border-amber-500 hover:bg-amber-50 rounded-xl p-5 transition disabled:opacity-50"
            >
              <span className="block text-lg font-bold text-slate-800">
                Solo Survivor
              </span>
              <span className="text-sm text-slate-600">
                Participarás únicamente en Survivor.
              </span>
            </button>
          </div>

          {guardandoModalidad && (
            <p className="text-center text-indigo-600 font-semibold mt-5">
              Guardando tu modalidad...
            </p>
          )}
        </div>
      </div>
    );
  }

  // =====================================================
  // INTERFAZ SURVIVOR
  // =====================================================

  const fechaLimiteFormateada = jornadaActiva?.fecha_limite
    ? new Date(jornadaActiva.fecha_limite).toLocaleString("es-MX", {
        timeZone: "America/Mexico_City",
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans pb-12">
      <div className="max-w-4xl mx-auto p-4 md:p-6 space-y-6">

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">
              🦖 Survivor <span className="text-indigo-600">Liga MX</span>
            </h1>
            <p className="text-slate-500 mt-1">
              Elige sabiamente, sobrevive al torneo.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/quiniela"
              className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg font-medium hover:bg-slate-50 transition shadow-sm flex items-center gap-2"
            >
              ← Quiniela
            </Link>

            <Link
              to="/ranking-survivor"
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition shadow-sm flex items-center gap-2"
            >
              🏆 Ranking
            </Link>

            {/* VINCULACIÓN DE TELEGRAM */}
            {cargandoTelegram ? (
              <button
                disabled
                className="px-4 py-2 bg-slate-200 text-slate-500 rounded-lg font-medium flex items-center gap-2"
              >
                ⌛ Consultando...
              </button>
            ) : telegramVinculado ? (
              <>
                <span className="px-4 py-2 bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg font-bold flex items-center gap-2">
                  ✓ Telegram vinculado
                </span>

                <button
                  onClick={desvincularTelegram}
                  disabled={procesandoTelegram}
                  className="px-4 py-2 bg-red-50 border border-red-200 text-red-700 rounded-lg font-medium hover:bg-red-100 transition disabled:opacity-50"
                >
                  {procesandoTelegram
                    ? "⌛ Procesando..."
                    : "Desvincular"}
                </button>
              </>
            ) : (
              <button
                onClick={vincularTelegram}
                disabled={procesandoTelegram}
                className="px-4 py-2 bg-sky-500 text-white rounded-lg font-medium hover:bg-sky-600 transition shadow-sm flex items-center gap-2 disabled:opacity-50"
              >
                {procesandoTelegram
                  ? "⌛ Procesando..."
                  : "✈️ Vincular Telegram"}
              </button>
            )}

            <button
              onClick={abrirHistorico}
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700 transition shadow-sm flex items-center gap-2"
            >
              📚 Histórico
            </button>

            <button
              onClick={() => setMostrarReglas(true)}
              className="px-4 py-2 bg-amber-100 text-amber-800 border border-amber-200 rounded-lg font-medium hover:bg-amber-200 transition shadow-sm flex items-center gap-2"
            >
              📜 Reglas
            </button>
          </div>
        </div>

        {/* MENSAJE DE ERROR DE TELEGRAM */}
        {mensajeTelegram && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-sm flex flex-wrap items-center justify-between gap-2">
            <span>{mensajeTelegram}</span>

            <button
              onClick={consultarEstadoTelegram}
              disabled={cargandoTelegram || procesandoTelegram}
              className="font-bold underline disabled:opacity-50"
            >
              Reintentar
            </button>
          </div>
        )}

        {/* Modalidad actual */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-indigo-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wider font-bold text-slate-500">
                Tu modalidad actual
              </p>

              <p className="text-lg font-extrabold text-indigo-700 mt-1">
                {modalidad === "ambas"
                  ? "Ambas modalidades"
                  : "Solo Survivor"}
              </p>

              <p className="text-sm text-slate-500 mt-1">
                {modalidad === "ambas"
                  ? "Tienes acceso a Quiniela y Survivor."
                  : "Tienes acceso únicamente a Survivor."}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold text-slate-500">
                Cambiar modalidad
              </label>

              <select
                value={modalidad}
                disabled={
                  guardandoModalidad ||
                  jornadaCerrada ||
                  !jornadaActiva ||
                  jornadaActiva.activa !== true
                }
                onChange={(e) => cambiarModalidad(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800 font-medium disabled:bg-slate-100 disabled:cursor-not-allowed"
              >
                <option value="ambas">Ambas modalidades</option>
                <option value="quiniela">Solo Quiniela</option>
                <option value="survivor">Solo Survivor</option>
              </select>

              {guardandoModalidad && (
                <span className="text-xs text-indigo-600 font-semibold">
                  Actualizando modalidad...
                </span>
              )}
            </div>
          </div>

          {jornadaCerrada && (
            <p className="text-sm text-red-600 mt-3">
              El plazo para cambiar tu modalidad ya terminó.
            </p>
          )}
        </div>

        {/* Estadísticas */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex flex-col items-center justify-center text-center">
            <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">
              Puntos Totales
            </span>
            <span className="text-4xl md:text-5xl font-extrabold text-emerald-600 mt-1">
              {puntosTotales}
            </span>
          </div>

          <div
            className={`p-5 rounded-2xl shadow-sm border flex flex-col items-center justify-center text-center transition-all ${
              estaEliminado
                ? "bg-red-50 border-red-200"
                : "bg-white border-slate-100"
            }`}
          >
            <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">
              Vidas Restantes
            </span>

            <div className="flex items-center gap-1 mt-1">
              {[...Array(3)].map((_, i) => {
                const estaViva = i < vidasRestantes;

                return (
                  <span
                    key={i}
                    className={`text-2xl md:text-3xl transition-all duration-300 ${
                      estaViva
                        ? "text-red-500 scale-100 drop-shadow-sm"
                        : "text-slate-200 scale-90 grayscale opacity-50"
                    }`}
                  >
                    ❤️
                  </span>
                );
              })}
            </div>

            {estaEliminado && (
              <span className="text-red-600 font-bold text-sm mt-2 animate-pulse bg-red-100 px-3 py-1 rounded-full">
                ¡ELIMINADO!
              </span>
            )}
          </div>
        </div>

        {/* Uso de equipos */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
          <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
            📊 Uso de Equipos{" "}
            <span className="text-xs font-normal text-slate-500 bg-slate-100 px-2 py-1 rounded-full">
              (Máx. 3 veces)
            </span>
          </h2>

          {usoEquipos.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {usoEquipos.map((item, index) => {
                const isFull = item.usos >= 3;

                return (
                  <div
                    key={index}
                    className={`flex items-center gap-2 px-3 py-2 rounded-full border text-sm font-medium transition ${
                      isFull
                        ? "bg-red-50 border-red-200 text-red-700"
                        : "bg-slate-50 border-slate-200 text-slate-700"
                    }`}
                  >
                    <span>{item.detalle}</span>

                    <span className="flex gap-1 ml-1">
                      {[...Array(3)].map((_, i) => (
                        <span
                          key={i}
                          className={`w-2.5 h-2.5 rounded-full ${
                            i < item.usos
                              ? isFull
                                ? "bg-red-500"
                                : "bg-indigo-500"
                              : "bg-slate-300"
                          }`}
                        ></span>
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-slate-500 text-sm italic">
              Aún no has seleccionado ningún equipo en esta temporada.
            </p>
          )}
        </div>

        {/* Jornada actual o última jornada */}
        {jornadaActiva && (
          <div
            className={`bg-white p-5 md:p-6 rounded-2xl shadow-md border-2 transition-all ${
              estaEliminado
                ? "border-slate-200 opacity-75"
                : jornadaCerrada
                  ? "border-red-200"
                  : "border-indigo-100"
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                ⚽ {jornadaActiva.nombre || `Jornada ${jornadaActiva.id}`}
              </h2>

              <span
                className={`text-xs px-3 py-1.5 rounded-full font-bold uppercase tracking-wide w-fit ${
                  jornadaCerrada
                    ? "bg-red-100 text-red-700"
                    : "bg-emerald-100 text-emerald-700"
                }`}
              >
                {jornadaCerrada ? "🔒 Jornada cerrada" : "🟢 Jornada abierta"}
              </span>
            </div>

            {/* Información del cierre */}
            <div
              className={`rounded-xl p-4 mb-5 border ${
                jornadaCerrada
                  ? "bg-red-50 border-red-200"
                  : "bg-emerald-50 border-emerald-200"
              }`}
            >
              <p
                className={`text-sm font-bold ${
                  jornadaCerrada ? "text-red-800" : "text-emerald-800"
                }`}
              >
                {jornadaCerrada
                  ? "El periodo de participación de esta jornada ha terminado."
                  : "Todavía puedes registrar o modificar tu selección."}
              </p>

              {fechaLimiteFormateada && (
                <p
                  className={`text-sm mt-1 ${
                    jornadaCerrada ? "text-red-700" : "text-emerald-700"
                  }`}
                >
                  Cierre de jornada: {fechaLimiteFormateada} (hora de México).
                </p>
              )}

              {jornadaActiva.activa !== true && (
                <p className="text-sm text-red-700 mt-1">
                  Esta jornada fue cerrada por el administrador.
                </p>
              )}
            </div>

            {mensajeAdvertencia && !estaEliminado && (
              <div className="bg-amber-50 border-l-4 border-amber-400 p-4 mb-4 rounded-r-lg text-sm text-amber-800 flex items-start gap-3">
                <span className="text-xl mt-0.5">⚠️</span>
                <span className="font-medium">
                  {mensajeAdvertencia}
                </span>
              </div>
            )}

            {estaEliminado ? (
              <div className="text-center py-8">
                <p className="text-slate-600 mb-6 text-lg">
                  Has agotado tus 3 vidas. Ya no puedes hacer más selecciones en este torneo.
                </p>

                <button
                  onClick={() => setMostrarModalEliminado(true)}
                  className="bg-slate-800 hover:bg-slate-900 text-white text-lg font-bold px-8 py-3 rounded-xl shadow-lg transition transform hover:scale-105 flex items-center gap-2 mx-auto"
                >
                  🏳️ Ver Estado de Eliminación
                </button>
              </div>
            ) : jornadaCerrada ? (
              <div className="text-center py-8 bg-slate-50 rounded-xl border border-slate-200 border-dashed">
                {equipoSeleccionado ? (
                  <>
                    <p className="text-slate-500 text-sm font-semibold mb-2">
                      Tu selección registrada:
                    </p>
                    <p className="text-slate-800 text-xl font-extrabold">
                      {equipoSeleccionado}
                    </p>
                  </>
                ) : (
                  <p className="text-slate-600 font-medium">
                    ⏰ No tienes una selección registrada para esta jornada.
                  </p>
                )}

                <p className="text-sm text-slate-500 mt-3">
                  Ya no es posible registrar ni modificar selecciones.
                </p>
              </div>
            ) : (
              <>
                <p className="text-slate-600 mb-3 font-medium">
                  Selecciona un equipo para esta jornada:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
                  {equiposDisponibles.map((op, idx) => {
                    const valorCompleto = `${op.nombre} (vs ${op.rival})`;

                    const uso =
                      usoEquipos.find(
                        (u) =>
                          u.detalle.toLowerCase() ===
                          op.nombre.toLowerCase()
                      )?.usos || 0;

                    const isDisabled = uso >= 3;
                    const isSelected =
                      equipoSeleccionado === valorCompleto;

                    return (
                      <button
                        key={`${op.nombre}_${op.rival}_${idx}`}
                        disabled={isDisabled}
                        onClick={() =>
                          setEquipoSeleccionado(valorCompleto)
                        }
                        className={`relative p-4 rounded-xl border-2 text-left transition-all flex flex-col gap-1 ${
                          isSelected
                            ? "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200"
                            : isDisabled
                              ? "border-slate-100 bg-slate-50 opacity-60 cursor-not-allowed"
                              : "border-slate-200 bg-white hover:border-indigo-300 hover:shadow-md"
                        }`}
                      >
                        <div className="flex justify-between items-start">
                          <span
                            className={`font-bold text-lg ${
                              isDisabled
                                ? "text-slate-500 line-through"
                                : "text-slate-800"
                            }`}
                          >
                            {op.nombre}
                          </span>

                          {isSelected && (
                            <span className="text-indigo-600 text-xl font-bold">
                              ✓
                            </span>
                          )}
                        </div>

                        <span className="text-sm text-slate-500">
                          vs {op.rival}
                        </span>

                        <div className="mt-3 flex items-center gap-1.5 pt-2 border-t border-slate-100">
                          <div className="flex gap-1">
                            {[...Array(3)].map((_, i) => (
                              <span
                                key={i}
                                className={`w-3 h-3 rounded-full ${
                                  i < uso
                                    ? isDisabled
                                      ? "bg-red-400"
                                      : "bg-indigo-500"
                                    : "bg-slate-200"
                                }`}
                              ></span>
                            ))}
                          </div>

                          <span
                            className={`text-xs font-bold ${
                              isDisabled
                                ? "text-red-600"
                                : "text-slate-400"
                            }`}
                          >
                            {uso}/3 usos
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {equiposDisponibles.length === 0 && (
                  <div className="text-center py-6 bg-orange-50 rounded-xl border border-orange-200 text-orange-800 font-medium">
                    ⚠️ No se encontraron equipos disponibles para esta jornada.
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-4 items-center pt-2">
                  <button
                    onClick={guardarSeleccion}
                    disabled={
                      !equipoSeleccionado ||
                      jornadaCerrada ||
                      jornadaActiva.activa !== true ||
                      equiposDisponibles.length === 0
                    }
                    className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white px-8 py-3.5 rounded-xl font-bold text-lg shadow-md transition transform active:scale-95 flex items-center justify-center gap-2"
                  >
                    💾 Confirmar Selección
                  </button>

                  {equipoSeleccionado && (
                    <span className="text-sm text-slate-500 bg-slate-100 px-4 py-2 rounded-lg">
                      Elegido:{" "}
                      <span className="font-bold text-slate-800">
                        {equipoSeleccionado}
                      </span>
                    </span>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {!jornadaActiva && (
          <div className="bg-white p-6 rounded-2xl border border-amber-200 text-center text-amber-800">
            No hay jornadas registradas en la temporada actual.
          </div>
        )}

        {/* Historial de la temporada activa */}
        <div className="bg-white p-5 md:p-6 rounded-2xl shadow-sm border border-slate-100">
          <h2 className="text-xl font-bold text-slate-800 mb-4 flex items-center gap-2">
            📜 Historial de Selecciones — Temporada actual
          </h2>

          {historial.length > 0 ? (
            <div className="space-y-3">
              {historial.map((item, index) =>
                renderFilaHistorial(item, index)
              )}
            </div>
          ) : (
            <div className="text-center py-8 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No hay historial disponible en esta temporada aún. ¡Haz tu primera selección!
            </div>
          )}
        </div>

        {/* Histórico de temporadas anteriores */}
        {mostrarHistorico && (
          <div
            className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 md:p-5 z-50"
            onClick={() => setMostrarHistorico(false)}
          >
            <div
              className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl relative max-h-[92vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 md:p-6 border-b border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-extrabold text-slate-900">
                    📚 Mi Histórico Survivor
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Tus resultados de temporadas anteriores.
                  </p>
                </div>

                <button
                  onClick={() => setMostrarHistorico(false)}
                  className="text-slate-500 hover:text-slate-900 text-3xl font-bold w-10 h-10 flex items-center justify-center rounded-full bg-slate-100"
                  aria-label="Cerrar histórico"
                >
                  &times;
                </button>
              </div>

              <div className="p-5 md:p-6 overflow-y-auto">
                {cargandoHistorico ? (
                  <div className="text-center py-12">
                    <p className="text-lg font-bold text-slate-700">
                      Cargando tu histórico...
                    </p>
                    <p className="text-sm text-slate-500 mt-2">
                      Consultando tus resultados de temporadas anteriores.
                    </p>
                  </div>
                ) : errorHistorico ? (
                  <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-5 text-center">
                    <p className="font-bold mb-3">
                      No se pudo cargar tu histórico.
                    </p>
                    <p className="text-sm mb-4">{errorHistorico}</p>

                    <button
                      onClick={cargarHistoricoCompleto}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-lg font-bold"
                    >
                      Reintentar
                    </button>
                  </div>
                ) : historicoTemporadas.length === 0 ? (
                  <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    <p className="text-4xl mb-3">📜</p>
                    <p className="font-bold text-slate-700">
                      Todavía no tienes temporadas anteriores.
                    </p>
                    <p className="text-sm text-slate-500 mt-2">
                      Cuando existan temporadas anteriores con jornadas, aparecerán aquí.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {historicoTemporadas.map((temporada) => (
                      <div
                        key={temporada.id}
                        className="border border-slate-200 rounded-2xl overflow-hidden"
                      >
                        <div className="bg-slate-800 text-white p-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <h3 className="text-xl font-extrabold">
                                {temporada.nombre}
                              </h3>
                              <p className="text-slate-300 text-xs mt-1">
                                Temporada anterior
                              </p>
                            </div>

                            <div className="flex flex-wrap gap-3">
                              <div className="bg-white/10 rounded-lg px-3 py-2 text-center">
                                <span className="block text-xs text-slate-300">
                                  Puntos
                                </span>
                                <span className="font-extrabold text-xl">
                                  {temporada.puntos}
                                </span>
                              </div>

                              <div className="bg-white/10 rounded-lg px-3 py-2 text-center">
                                <span className="block text-xs text-slate-300">
                                  Vidas
                                </span>
                                <span className="font-extrabold text-xl">
                                  {temporada.vidasRestantes}/3
                                </span>
                              </div>

                              <div className="bg-white/10 rounded-lg px-3 py-2 text-center">
                                <span className="block text-xs text-slate-300">
                                  Estado
                                </span>
                                <span
                                  className={`font-bold text-sm ${
                                    temporada.eliminado
                                      ? "text-red-300"
                                      : "text-emerald-300"
                                  }`}
                                >
                                  {temporada.eliminado
                                    ? "Eliminado"
                                    : "Sobrevivió"}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="p-4 space-y-3">
                          {temporada.historial.length > 0 ? (
                            temporada.historial.map((item, index) =>
                              renderFilaHistorial(item, index)
                            )
                          ) : (
                            <p className="text-sm text-slate-500 text-center py-5">
                              No hay jornadas registradas para esta temporada.
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-slate-200 flex justify-end">
                <button
                  onClick={() => setMostrarHistorico(false)}
                  className="bg-slate-800 hover:bg-slate-900 text-white font-bold px-6 py-3 rounded-xl"
                >
                  Cerrar histórico
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Eliminación */}
        {estaEliminado && mostrarModalEliminado && (
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 transition-opacity"
            onClick={() => setMostrarModalEliminado(false)}
          >
            <div
              className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl text-center relative border-4 border-red-100"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-6xl mb-4 animate-bounce">
                🦖💀
              </div>

              <h2 className="text-3xl font-extrabold text-slate-800 mb-3">
                ¡Fin del Camino!
              </h2>

              <p className="text-lg text-slate-600 mb-2">
                Has perdido tus{" "}
                <span className="font-bold text-red-600">
                  Tres Vidas
                </span>{" "}
                en este torneo.
              </p>

              <p className="text-base text-emerald-700 font-semibold mb-8 bg-emerald-50 p-4 rounded-xl border border-emerald-100">
                ¡Pero no te preocupes, nos vemos en el próximo torneo! 🎉🍻
              </p>

              <button
                onClick={() => setMostrarModalEliminado(false)}
                className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold text-lg py-3.5 px-6 rounded-xl shadow-lg transition transform hover:scale-[1.02] active:scale-95"
              >
                ¡Entendido! 👍
              </button>
            </div>
          </div>
        )}

        {/* Modal de Reglas */}
        {mostrarReglas && (
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50"
            onClick={() => setMostrarReglas(false)}
          >
            <div
              className="bg-white rounded-2xl p-6 max-w-lg w-full shadow-2xl relative max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => setMostrarReglas(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-800 text-2xl font-bold transition bg-slate-100 rounded-full w-9 h-9 flex items-center justify-center"
              >
                &times;
              </button>

              <h2 className="text-2xl font-bold mb-4 text-center text-indigo-700 border-b pb-3">
                🦖 Survivor Liga MX
              </h2>

              <div className="space-y-4 text-slate-700 text-sm md:text-base leading-relaxed mb-6">
                <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100">
                  <h3 className="font-bold text-slate-800 mb-2 flex items-center gap-2">
                    📋 Reglas del Juego
                  </h3>

                  <ul className="list-disc list-inside space-y-2 text-slate-600">
                    <li>
                      Cada participante puede elegir{" "}
                      <strong className="text-slate-800">
                        máximo 3 veces
                      </strong>{" "}
                      al mismo equipo durante toda la temporada.
                    </li>

                    <li>
                      <strong className="text-emerald-700">
                        Gana:
                      </strong>{" "}
                      +3 Puntos |{" "}
                      <strong className="text-amber-700">
                        Empata:
                      </strong>{" "}
                      +1 Punto |{" "}
                      <strong className="text-red-700">
                        Pierde:
                      </strong>{" "}
                      0 Puntos y <strong>-1 Vida</strong>.
                    </li>

                    <li>
                      Solamente tenemos{" "}
                      <strong className="text-red-600">
                        3 VIDAS
                      </strong>{" "}
                      en la temporada. Gana quien sobreviva con más puntos.
                    </li>

                    <li>
                      Si un partido es{" "}
                      <strong className="text-blue-700">
                        pospuesto
                      </strong>
                      , no contará y podrás cambiar tu selección cuando se reactive.
                    </li>
                  </ul>
                </div>

                <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-100">
                  <h3 className="font-bold text-slate-800 mb-2 flex items-center gap-2">
                    🏆 Premios Survivor
                  </h3>

                  <ul className="space-y-2 text-slate-600">
                    <li className="flex justify-between items-center">
                      <span>🥇 Primer Lugar</span>
                      <strong className="text-emerald-700 text-lg">
                        $3,030.00
                      </strong>
                    </li>

                    <li className="flex justify-between items-center">
                      <span>🥈 Segundo Lugar</span>
                      <strong className="text-emerald-700 text-lg">
                        $1,550.00
                      </strong>
                    </li>

                    <li className="flex justify-between items-center">
                      <span>🥉 Tercer Lugar</span>
                      <strong className="text-emerald-700 text-lg">
                        $750.00
                      </strong>
                    </li>

                    <li className="flex justify-between items-center">
                      <span>4️⃣ Cuarto Lugar</span>
                      <strong className="text-emerald-700 text-lg">
                        $360.00
                      </strong>
                    </li>

                    <li className="flex justify-between items-center">
                      <span>5️⃣ Quinto Lugar</span>
                      <strong className="text-emerald-700 text-lg">
                        $200.00
                      </strong>
                    </li>
                  </ul>
                </div>
              </div>

              <button
                onClick={() => setMostrarReglas(false)}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 rounded-xl transition-colors shadow-md text-lg"
              >
                ¡Entendido, a sobrevivir! 🚀
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
