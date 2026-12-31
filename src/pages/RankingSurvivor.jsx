
import { useEffect, useState, useRef, useMemo } from "react";
import { supabase } from "../services/supabase";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { obtenerHoraMexico } from "../services/horario";

export default function AdminSurvivor() {
  //=========================================
  // ESTADOS
  //=========================================
  const [temporadaActual, setTemporadaActual] = useState(null);
  const [jornadas, setJornadas] = useState([]);
  const [jornadaSeleccionada, setJornadaSeleccionada] = useState("general");

  const [ranking, setRanking] = useState([]);
  const [reporteJornada, setReporteJornada] = useState([]);
  const [cargando, setCargando] = useState(true);

  const [rawSurvivor, setRawSurvivor] = useState([]);
  const [rawPerfiles, setRawPerfiles] = useState([]);
  const [rawPartidos, setRawPartidos] = useState([]);

  const [horaMexico, setHoraMexico] = useState(null);

  // Histórico personal (solo el usuario autenticado)
  const [mostrarHistorico, setMostrarHistorico] = useState(false);
  const [cargandoHistorico, setCargandoHistorico] = useState(false);
  const [errorHistorico, setErrorHistorico] = useState("");
  const [temporadasHistorico, setTemporadasHistorico] = useState([]);
  const [temporadaHistoricoSeleccionada, setTemporadaHistoricoSeleccionada] = useState("todas");
  const [historicoPersonal, setHistoricoPersonal] = useState([]);

  const tablaRef = useRef(null);
  const reporteRef = useRef(null);
  const tablaUsosRef = useRef(null);

  //=========================================
  // INICIALIZACIÓN
  //=========================================
  useEffect(() => {
    cargarDatosIniciales();

    const intervaloHora = setInterval(async () => {
      const hora = await obtenerHoraMexico();
      setHoraMexico(hora);
    }, 60000);

    return () => clearInterval(intervaloHora);
  }, []);

  useEffect(() => {
    if (
      temporadaActual &&
      rawPerfiles.length >= 0 &&
      jornadas.length >= 0 &&
      horaMexico
    ) {
      calcularRanking();
      cargarReporteJornada();
    }
  }, [
    jornadaSeleccionada,
    rawSurvivor,
    rawPerfiles,
    rawPartidos,
    jornadas,
    horaMexico,
    temporadaActual,
  ]);

  //=========================================
  // CARGA DE DATOS DE LA TEMPORADA ACTIVA
  //=========================================
  const cargarDatosIniciales = async () => {
    setCargando(true);

    try {
      const horaInicial = await obtenerHoraMexico();
      setHoraMexico(horaInicial);

      // 1. Obtener exclusivamente la temporada activa
      const { data: temporada, error: errorTemporada } = await supabase
        .from("temporadas")
        .select("*")
        .eq("activa", true)
        .maybeSingle();

      if (errorTemporada) throw errorTemporada;

      if (!temporada) {
        console.warn("No existe una temporada activa.");
        setTemporadaActual(null);
        setJornadas([]);
        setRawPerfiles([]);
        setRawPartidos([]);
        setRawSurvivor([]);
        return;
      }

      setTemporadaActual(temporada);

      // 2. Obtener únicamente las jornadas de esa temporada
      const { data: jornadasData, error: errorJornadas } = await supabase
        .from("jornadas")
        .select("*")
        .eq("temporada_id", temporada.id)
        .order("id", { ascending: true });

      if (errorJornadas) throw errorJornadas;

      const jornadasActuales = jornadasData || [];
      setJornadas(jornadasActuales);

      const jornadaIds = jornadasActuales.map((j) => j.id);

      // 3. Obtener perfiles
      const { data: perfilesData, error: errorPerfiles } = await supabase
        .from("profiles")
        .select("*");

      if (errorPerfiles) throw errorPerfiles;

      setRawPerfiles(perfilesData || []);

      // Si la temporada todavía no tiene jornadas,
      // no se consultan registros de otras temporadas.
      if (jornadaIds.length === 0) {
        setRawPartidos([]);
        setRawSurvivor([]);
        return;
      }

      // 4. Obtener exclusivamente partidos de sus jornadas
      const { data: partidosData, error: errorPartidos } = await supabase
        .from("partidos")
        .select("*")
        .in("jornada_id", jornadaIds);

      if (errorPartidos) throw errorPartidos;

      setRawPartidos(partidosData || []);

      // 5. Obtener exclusivamente selecciones Survivor
      // de las jornadas de la temporada activa
      const { data: survivorData, error: errorSurvivor } = await supabase
        .from("survivor")
        .select("*")
        .in("jornada_id", jornadaIds);

      if (errorSurvivor) throw errorSurvivor;

      setRawSurvivor(survivorData || []);

      // Al cambiar de temporada, regresar al ranking general
      setJornadaSeleccionada("general");
    } catch (error) {
      console.error("Error cargando AdminSurvivor:", error);
      alert("No fue posible cargar los datos de la temporada activa.");
    } finally {
      setCargando(false);
    }
  };

  //=========================================
  // VALIDACIÓN DE TEMPORADA Y JORNADA
  //=========================================
  const jornadaActualObj = jornadas.find(
    (j) => Number(j.id) === Number(jornadaSeleccionada)
  );

  const jornadaEstaCerrada = useMemo(() => {
    if (jornadaSeleccionada === "general") return true;
    if (!jornadaActualObj || !horaMexico) return false;

    const cerradaPorTiempo =
      jornadaActualObj.fecha_limite &&
      horaMexico >= new Date(jornadaActualObj.fecha_limite);

    const cerradaManualmente =
      jornadaActualObj.activa === false ||
      jornadaActualObj.cerrada === true ||
      jornadaActualObj.estado === "cerrada";

    return Boolean(cerradaPorTiempo || cerradaManualmente);
  }, [jornadaSeleccionada, jornadaActualObj, horaMexico]);

  //=========================================
  // CÁLCULO DEL RANKING SURVIVOR
  //=========================================
  const calcularRanking = () => {
    if (!temporadaActual) {
      setRanking([]);
      return;
    }

    const horaActual = horaMexico || new Date();

    const jornadasAProcesar = jornadas.filter((j) => {
      if (jornadaSeleccionada === "general") return true;
      return Number(j.id) <= Number(jornadaSeleccionada);
    });

    const jornadasOrdenadas = [...jornadasAProcesar].sort(
      (a, b) => Number(a.id) - Number(b.id)
    );

    const acumulado = {};

    rawPerfiles.forEach((usuario) => {
      acumulado[usuario.id] = {
        usuario_id: usuario.id,
        nombre:
          usuario?.nombre_usuario ||
          usuario?.nombre ||
          usuario?.nombre_completo ||
          "Sin nombre",
        puntos: 0,
        vidas: 0,
        equipoElegido: "-",
        tuvoInfraccion: false,
        equiposUsados: new Set(),
        historial: {},
      };
    });

    // Equipos diferentes utilizados por participante
    rawSurvivor.forEach((s) => {
      if (!s.equipo || !String(s.equipo).trim()) return;

      const equipoBase = s.equipo.split(" (vs ")[0].trim();

      if (acumulado[s.usuario_id]) {
        acumulado[s.usuario_id].equiposUsados.add(equipoBase);
      }
    });

    // Agrupar selecciones por usuario y equipo
    const seleccionesPorUsuarioYEquipo = {};

    rawSurvivor.forEach((s) => {
      if (!s.equipo || !String(s.equipo).trim()) return;

      if (!seleccionesPorUsuarioYEquipo[s.usuario_id]) {
        seleccionesPorUsuarioYEquipo[s.usuario_id] = {};
      }

      const baseTeam = s.equipo
        .split(" (vs ")[0]
        .trim()
        .toLowerCase();

      if (!seleccionesPorUsuarioYEquipo[s.usuario_id][baseTeam]) {
        seleccionesPorUsuarioYEquipo[s.usuario_id][baseTeam] = [];
      }

      seleccionesPorUsuarioYEquipo[s.usuario_id][baseTeam].push(s);
    });

    // Detectar cuarta selección y posteriores del mismo equipo
    const seleccionesInfraccion = new Set();

    Object.keys(seleccionesPorUsuarioYEquipo).forEach((userId) => {
      Object.keys(seleccionesPorUsuarioYEquipo[userId]).forEach((team) => {
        const selecciones = seleccionesPorUsuarioYEquipo[userId][team].sort(
          (a, b) => Number(a.jornada_id) - Number(b.jornada_id)
        );

        for (let i = 3; i < selecciones.length; i++) {
          seleccionesInfraccion.add(
            `${userId}_${selecciones[i].jornada_id}`
          );
        }
      });
    });

    // Procesar jornadas de la temporada activa
    for (const jornada of jornadasOrdenadas) {
      const cerradaPorTiempo =
        jornada.fecha_limite &&
        horaActual >= new Date(jornada.fecha_limite);

      const cerradaManualmente =
        jornada.activa === false ||
        jornada.cerrada === true ||
        jornada.estado === "cerrada";

      const esPasadaYCerrada =
        Boolean(cerradaPorTiempo || cerradaManualmente);

      const eleccionesJornada = rawSurvivor.filter(
        (s) => Number(s.jornada_id) === Number(jornada.id)
      );

      rawPerfiles.forEach((usuario) => {
        const seleccion = eleccionesJornada.find(
          (s) =>
            s.usuario_id === usuario.id &&
            s.equipo &&
            String(s.equipo).trim() !== ""
        );

        const registroAcumulado = acumulado[usuario.id];
        if (!registroAcumulado) return;

        registroAcumulado.historial[jornada.id] = {
          puntos: 0,
          perdioVida: false,
          tipo: "-",
        };

        if (jornadaSeleccionada !== "general") {
          registroAcumulado.equipoElegido = seleccion
            ? seleccion.equipo
            : "Sin selección";
        }

        // Sin selección en jornada cerrada
        if (!seleccion && esPasadaYCerrada) {
          if (registroAcumulado.vidas < 3) {
            registroAcumulado.vidas += 1;
            registroAcumulado.historial[jornada.id] = {
              puntos: 0,
              perdioVida: true,
              tipo: "X",
            };
          }
          return;
        }

        if (!seleccion) return;

        const esInfraccion = seleccionesInfraccion.has(
          `${usuario.id}_${jornada.id}`
        );

        const partes = seleccion.equipo.split(" (vs ");

        const nombreEquipoBase = partes[0].trim().toLowerCase();

        const nombreRivalBase =
          partes.length > 1
            ? partes[1].replace(")", "").trim().toLowerCase()
            : null;

        const partido = rawPartidos.find((p) => {
          if (Number(p.jornada_id) !== Number(jornada.id)) return false;

          const localLimpio = p.local.trim().toLowerCase();
          const visitaLimpio = p.visitante.trim().toLowerCase();

          const esEquipoLocal = localLimpio === nombreEquipoBase;
          const esEquipoVisita = visitaLimpio === nombreEquipoBase;

          if (!esEquipoLocal && !esEquipoVisita) return false;

          if (nombreRivalBase) {
            return (
              (esEquipoLocal && visitaLimpio === nombreRivalBase) ||
              (esEquipoVisita && localLimpio === nombreRivalBase)
            );
          }

          return true;
        });

        if (!partido || !partido.resultado) return;

        let puntos = 0;
        let perdio = false;

        // Infracción por exceder tres usos
        if (esInfraccion) {
          puntos = 0;
          perdio = true;
          registroAcumulado.tuvoInfraccion = true;

          registroAcumulado.historial[jornada.id] = {
            puntos: 0,
            perdioVida: true,
            tipo: "X",
          };
        } else {
          const esLocal =
            partido.local.trim().toLowerCase() === nombreEquipoBase;

          if (esLocal) {
            if (partido.resultado === "L") {
              puntos = 3;
              registroAcumulado.historial[jornada.id] = {
                puntos: 3,
                perdioVida: false,
                tipo: "3",
              };
            } else if (partido.resultado === "E") {
              puntos = 1;
              registroAcumulado.historial[jornada.id] = {
                puntos: 1,
                perdioVida: false,
                tipo: "1",
              };
            } else if (partido.resultado === "V") {
              perdio = true;
              registroAcumulado.historial[jornada.id] = {
                puntos: 0,
                perdioVida: true,
                tipo: "X",
              };
            }
          } else {
            if (partido.resultado === "V") {
              puntos = 3;
              registroAcumulado.historial[jornada.id] = {
                puntos: 3,
                perdioVida: false,
                tipo: "3",
              };
            } else if (partido.resultado === "E") {
              puntos = 1;
              registroAcumulado.historial[jornada.id] = {
                puntos: 1,
                perdioVida: false,
                tipo: "1",
              };
            } else if (partido.resultado === "L") {
              perdio = true;
              registroAcumulado.historial[jornada.id] = {
                puntos: 0,
                perdioVida: true,
                tipo: "X",
              };
            }
          }
        }

        registroAcumulado.puntos += puntos;

        if (perdio && registroAcumulado.vidas < 3) {
          registroAcumulado.vidas += 1;
        }
      });
    }

    let rankingFinal = Object.values(acumulado).map((fila) => ({
      ...fila,
      equiposUsados: fila.equiposUsados.size,
    }));

    // En jornadas individuales no mostrar eliminados
    if (jornadaSeleccionada !== "general") {
      rankingFinal = rankingFinal.filter((fila) => fila.vidas < 3);
    }

    rankingFinal.sort((a, b) => {
      if (a.vidas !== b.vidas) return a.vidas - b.vidas;
      if (b.puntos !== a.puntos) return b.puntos - a.puntos;
      return a.nombre.localeCompare(b.nombre);
    });

    setRanking(rankingFinal);
  };

  //=========================================
  // HISTÓRICO PERSONAL DEL USUARIO
  //=========================================
  const cargarHistoricoPersonal = async () => {
    setCargandoHistorico(true);
    setErrorHistorico("");
    setHistoricoPersonal([]);

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      const usuarioId = authData?.user?.id;
      if (!usuarioId) {
        throw new Error("Debes iniciar sesión para consultar tu histórico.");
      }

      const horaActual = horaMexico || (await obtenerHoraMexico()) || new Date();
      const { data: temporadasData, error: temporadasError } = await supabase
        .from("temporadas")
        .select("id, nombre")
        .order("id", { ascending: true });
      if (temporadasError) throw temporadasError;

      const temporadas = temporadasData || [];
      setTemporadasHistorico(temporadas);
      if (!temporadas.length) {
        setHistoricoPersonal([]);
        return;
      }

      const temporadaIds = temporadas.map((t) => t.id);
      const { data: jornadasData, error: jornadasError } = await supabase
        .from("jornadas")
        .select("*")
        .in("temporada_id", temporadaIds)
        .order("id", { ascending: true });
      if (jornadasError) throw jornadasError;

      const jornadasCerradas = (jornadasData || []).filter((j) => {
        const porTiempo = j.fecha_limite && horaActual >= new Date(j.fecha_limite);
        const manual = j.activa === false || j.cerrada === true || j.estado === "cerrada";
        return Boolean(porTiempo || manual);
      });

      if (!jornadasCerradas.length) {
        setHistoricoPersonal([]);
        return;
      }

      const jornadaIds = jornadasCerradas.map((j) => j.id);
      // La consulta de selecciones está limitada al ID del usuario autenticado.
      const { data: seleccionesData, error: seleccionesError } = await supabase
        .from("survivor")
        .select("*")
        .eq("usuario_id", usuarioId)
        .in("jornada_id", jornadaIds);
      if (seleccionesError) throw seleccionesError;

      const { data: partidosData, error: partidosError } = await supabase
        .from("partidos")
        .select("*")
        .in("jornada_id", jornadaIds);
      if (partidosError) throw partidosError;

      const selecciones = seleccionesData || [];
      const partidos = partidosData || [];
      const jornadasPorTemporada = {};
      jornadasCerradas.forEach((j) => {
        if (!jornadasPorTemporada[j.temporada_id]) {
          jornadasPorTemporada[j.temporada_id] = [];
        }
        jornadasPorTemporada[j.temporada_id].push(j);
      });

      const filas = [];
      temporadas.forEach((temporada) => {
        let puntosAcumulados = 0;
        let vidasPerdidas = 0;
        const usosPorEquipo = {};
        const jornadasTemporada = (jornadasPorTemporada[temporada.id] || [])
          .slice()
          .sort((a, b) => Number(a.id) - Number(b.id));

        jornadasTemporada.forEach((jornada) => {
          const seleccion = selecciones.find(
            (s) => Number(s.jornada_id) === Number(jornada.id) && s.equipo && String(s.equipo).trim()
          );

          let equipo = seleccion?.equipo || "Sin selección";
          let rival = "—";
          let estado = "Sin selección";
          let puntosJornada = 0;
          let perdioVida = false;

          if (!seleccion) {
            vidasPerdidas = Math.min(3, vidasPerdidas + 1);
            perdioVida = true;
          } else {
            const partes = String(seleccion.equipo).split(" (vs ");
            const equipoBase = partes[0].trim().toLowerCase();
            const rivalBase = partes.length > 1
              ? partes[1].replace(")", "").trim().toLowerCase()
              : null;
            rival = partes.length > 1 ? partes[1].replace(")", "").trim() : "—";

            const usos = (usosPorEquipo[equipoBase] || 0) + 1;
            usosPorEquipo[equipoBase] = usos;
            const esInfraccion = usos >= 4;

            const partido = partidos.find((p) => {
              if (Number(p.jornada_id) !== Number(jornada.id)) return false;
              const local = String(p.local || "").trim().toLowerCase();
              const visitante = String(p.visitante || "").trim().toLowerCase();
              const coincideEquipo = local === equipoBase || visitante === equipoBase;
              if (!coincideEquipo) return false;
              if (!rivalBase) return true;
              return (local === equipoBase && visitante === rivalBase) ||
                (visitante === equipoBase && local === rivalBase);
            });

            if (!partido || !partido.resultado) {
              estado = "Pendiente / sin resultado";
            } else if (esInfraccion) {
              estado = `Infracción: uso ${usos} del equipo`;
              vidasPerdidas = Math.min(3, vidasPerdidas + 1);
              perdioVida = true;
            } else {
              const esLocal = String(partido.local || "").trim().toLowerCase() === equipoBase;
              const gano = esLocal
                ? partido.resultado === "L"
                : partido.resultado === "V";
              const empato = partido.resultado === "E";

              if (gano) {
                estado = "Ganó";
                puntosJornada = 3;
              } else if (empato) {
                estado = "Empató";
                puntosJornada = 1;
              } else {
                estado = "Perdió";
                vidasPerdidas = Math.min(3, vidasPerdidas + 1);
                perdioVida = true;
              }
            }
          }

          puntosAcumulados += puntosJornada;
          filas.push({
            temporadaId: temporada.id,
            temporada: temporada.nombre,
            jornadaId: jornada.id,
            jornada: jornada.nombre || `Jornada ${jornada.id}`,
            equipo,
            rival,
            estado,
            puntosJornada,
            puntosAcumulados,
            perdioVida,
            vidasPerdidas,
            vidasRestantes: Math.max(0, 3 - vidasPerdidas),
          });
        });
      });

      setHistoricoPersonal(filas);
      setTemporadaHistoricoSeleccionada("todas");
    } catch (error) {
      console.error("Error cargando histórico personal Survivor:", error);
      setErrorHistorico(error?.message || "No fue posible cargar tu histórico.");
    } finally {
      setCargandoHistorico(false);
    }
  };

  const abrirHistoricoPersonal = async () => {
    setMostrarHistorico(true);
    await cargarHistoricoPersonal();
  };

  //=========================================
  // REPORTE DE ELECCIONES
  //=========================================
  const cargarReporteJornada = () => {
    if (jornadaSeleccionada === "general") {
      setReporteJornada([]);
      return;
    }

    if (!jornadaEstaCerrada) {
      setReporteJornada([]);
      return;
    }

    const eleccionesJornada = rawSurvivor.filter(
      (item) =>
        Number(item.jornada_id) === Number(jornadaSeleccionada)
    );

    const filas = rawPerfiles.map((perfil) => {
      const seleccion = eleccionesJornada.find(
        (item) =>
          item.usuario_id === perfil.id &&
          item.equipo &&
          String(item.equipo).trim() !== ""
      );

      const participante =
        perfil?.nombre_usuario ||
        perfil?.nombre ||
        perfil?.nombre_completo ||
        "Sin nombre";

      return {
        participante,
        seleccion: seleccion ? seleccion.equipo : "Sin selección",
      };
    });

    filas.sort((a, b) =>
      a.participante.localeCompare(b.participante)
    );

    setReporteJornada(filas);
  };

  //=========================================
  // MATRIZ DE USOS POR EQUIPO
  //=========================================
  const datosUsosEquipo = useMemo(() => {
    const usuarios = rawPerfiles.map((u) => ({
      id: u.id,
      nombre:
        u.nombre_usuario ||
        u.nombre ||
        u.nombre_completo ||
        "Sin nombre",
    }));

    const equiposLigaMx = rawPartidos
      .reduce((acc, p) => {
        if (p.local && !acc.includes(p.local)) acc.push(p.local);
        if (p.visitante && !acc.includes(p.visitante)) {
          acc.push(p.visitante);
        }
        return acc;
      }, [])
      .sort((a, b) => a.localeCompare(b));

    const conteo = {};

    rawSurvivor.forEach((registro) => {
      if (!registro.equipo || !String(registro.equipo).trim()) return;

      const usuarioId = registro.usuario_id;
      const equipoBase = registro.equipo.split(" (vs ")[0].trim();

      if (!conteo[usuarioId]) conteo[usuarioId] = {};
      if (!conteo[usuarioId][equipoBase]) {
        conteo[usuarioId][equipoBase] = 0;
      }

      conteo[usuarioId][equipoBase]++;
    });

    const resultado = equiposLigaMx.map((equipo) => {
      const usosPorUsuario = usuarios.map((usuario) => ({
        usuario_id: usuario.id,
        cantidad: conteo[usuario.id]?.[equipo] || 0,
      }));

      return { equipo, usosPorUsuario };
    });

    return { usuarios, resultado };
  }, [rawPerfiles, rawPartidos, rawSurvivor]);

  //=========================================
  // EXPORTAR RANKING DETALLADO JPG
  //=========================================
  const exportarRankingDetallado = async () => {
    if (ranking.length === 0) {
      alert("No hay datos para exportar.");
      return;
    }

    try {
      const container = document.createElement("div");

      container.style.position = "fixed";
      container.style.top = "0";
      container.style.left = "0";
      container.style.width = "max-content";
      container.style.background = "white";
      container.style.padding = "40px";
      container.style.zIndex = "9999";
      container.style.fontFamily = "system-ui, -apple-system, sans-serif";

      const title = document.createElement("h2");

      title.textContent =
        `Ranking Survivor - ${temporadaActual?.nombre || ""} - ` +
        (jornadaSeleccionada === "general"
          ? "Acumulado"
          : jornadaActualObj?.nombre);

      title.style.fontSize = "24px";
      title.style.fontWeight = "bold";
      title.style.marginBottom = "20px";
      title.style.textAlign = "center";
      title.style.color = "#0f172a";

      container.appendChild(title);

      const table = document.createElement("table");

      table.style.borderCollapse = "collapse";
      table.style.width = "100%";
      table.style.fontSize = "12px";

      const thStyle =
        "border:1px solid #cbd5e1;padding:8px 12px;text-align:center;background-color:#f8fafc;font-weight:bold;color:#475569;";

      const tdStyle =
        "border:1px solid #e2e8f0;padding:8px 12px;text-align:center;color:#334155;vertical-align:middle;";

      const tdLeft =
        "border:1px solid #e2e8f0;padding:8px 12px;text-align:left;color:#334155;vertical-align:middle;";

      const tdNarrow =
        "border:1px solid #e2e8f0;padding:8px 4px;text-align:center;color:#334155;vertical-align:middle;width:70px;";

      const jornadasParaExportar = [...jornadas].sort(
        (a, b) => Number(a.id) - Number(b.id)
      );

      const thead = document.createElement("thead");
      const headerRow = document.createElement("tr");

      const headers = ["Pos", "Participante", "Puntos", "Usos Equip"];

      jornadasParaExportar.forEach((_, idx) => {
        headers.push(`J${idx + 1}`);
      });

      headers.push("Vidas");

      headers.forEach((h) => {
        const th = document.createElement("th");
        th.textContent = h;
        th.style.cssText = h === "Usos Equip"
          ? thStyle.replace("padding:8px 12px", "padding:8px 4px;width:70px")
          : thStyle;

        headerRow.appendChild(th);
      });

      thead.appendChild(headerRow);
      table.appendChild(thead);

      const tbody = document.createElement("tbody");

      ranking.forEach((fila, index) => {
        const tr = document.createElement("tr");

        if (index === 0) tr.style.backgroundColor = "#fef9c3";
        else if (index === 1) tr.style.backgroundColor = "#f1f5f9";
        else if (index === 2) tr.style.backgroundColor = "#ffedd5";

        const posTd = document.createElement("td");
        posTd.textContent = index + 1;
        posTd.style.cssText = tdStyle + "font-weight:bold;";
        tr.appendChild(posTd);

        const nameTd = document.createElement("td");
        nameTd.textContent = fila.nombre;
        nameTd.style.cssText = tdLeft + "font-weight:bold;";
        tr.appendChild(nameTd);

        const ptsTd = document.createElement("td");
        ptsTd.textContent = fila.puntos;
        ptsTd.style.cssText = tdStyle + "font-weight:bold;";
        tr.appendChild(ptsTd);

        const eqTd = document.createElement("td");
        eqTd.textContent = fila.equiposUsados;
        eqTd.style.cssText = tdNarrow + "font-weight:bold;";
        tr.appendChild(eqTd);

        jornadasParaExportar.forEach((j) => {
          const jTd = document.createElement("td");

          const hist = fila.historial?.[j.id] || {
            tipo: "-",
            perdioVida: false,
          };

          if (hist.tipo === "X") {
            jTd.textContent = "X";
            jTd.style.cssText =
              tdNarrow + "font-weight:900;color:#dc2626;font-size:14px;";
          } else if (hist.tipo === "3") {
            jTd.textContent = "3";
            jTd.style.cssText =
              tdNarrow + "font-weight:bold;color:#16a34a;";
          } else if (hist.tipo === "1") {
            jTd.textContent = "1";
            jTd.style.cssText =
              tdNarrow + "font-weight:bold;color:#d97706;";
          } else {
            jTd.textContent = hist.tipo || "-";
            jTd.style.cssText = tdNarrow + "color:#94a3b8;";
          }

          tr.appendChild(jTd);
        });

        const vidasRestantes = Math.max(0, 3 - fila.vidas);
        const vidasTd = document.createElement("td");

        vidasTd.textContent = vidasRestantes;
        vidasTd.style.cssText =
          tdStyle +
          `font-weight:bold;color:${vidasRestantes === 0 ? "#dc2626" : "#0f172a"};`;

        tr.appendChild(vidasTd);
        tbody.appendChild(tr);
      });

      table.appendChild(tbody);
      container.appendChild(table);
      document.body.appendChild(container);

      await new Promise((resolve) => setTimeout(resolve, 300));

      const canvas = await html2canvas(container, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: "#ffffff",
        windowWidth: container.scrollWidth,
        windowHeight: container.scrollHeight,
      });

      document.body.removeChild(container);

      const link = document.createElement("a");
      link.download = `Ranking_Survivor_${temporadaActual?.nombre || "Temporada"}.jpg`;
      link.href = canvas.toDataURL("image/jpeg", 0.95);
      link.click();
    } catch (error) {
      console.error("Error al exportar JPG:", error);
      alert("Ocurrió un error al generar la imagen.");
    }
  };

  //=========================================
  // EXPORTAR TABLA DE ELECCIONES JPG
  //=========================================
  const exportarJPG = async (ref, nombreArchivo) => {
    if (!ref?.current) {
      alert("No hay contenido para exportar.");
      return;
    }

    try {
      const canvas = await html2canvas(ref.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
      });

      const link = document.createElement("a");
      link.download = `${nombreArchivo}.jpg`;
      link.href = canvas.toDataURL("image/jpeg", 0.95);
      link.click();
    } catch (error) {
      console.error("Error exportando imagen:", error);
      alert("No fue posible exportar la imagen.");
    }
  };

  //=========================================
  // EXPORTAR MATRIZ DE USOS PDF
  //=========================================
  const exportarTablaUsosPDF = () => {
    const { usuarios, resultado } = datosUsosEquipo;

    if (usuarios.length === 0 || resultado.length === 0) {
      alert("No hay datos para exportar.");
      return;
    }

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "pt",
      format: "a4",
    });

    const head = [["Equipo", ...usuarios.map((u) => u.nombre)]];

    const body = resultado.map((row) => [
      row.equipo,
      ...row.usosPorUsuario.map((u) => u.cantidad),
    ]);

    const jornadaNombre =
      jornadaSeleccionada === "general"
        ? "General"
        : jornadaActualObj?.nombre || "";

    doc.setFontSize(16);
    doc.text(
      `Usos por Equipo - ${temporadaActual?.nombre || ""} - ${jornadaNombre}`,
      40,
      40
    );

    autoTable(doc, {
      startY: 50,
      head,
      body,
      styles: {
        fontSize: 8,
        cellPadding: 4,
        halign: "center",
        valign: "middle",
      },
      headStyles: {
        fillColor: [243, 244, 246],
        textColor: [55, 65, 81],
        fontStyle: "bold",
        halign: "center",
      },
      columnStyles: {
        0: { halign: "left", fontStyle: "bold" },
      },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index > 0) {
          const valor = Number(data.cell.raw);

          if (valor === 1) {
            data.cell.styles.fillColor = [34, 197, 94];
            data.cell.styles.textColor = [255, 255, 255];
          } else if (valor === 2) {
            data.cell.styles.fillColor = [250, 204, 21];
            data.cell.styles.textColor = [0, 0, 0];
          } else if (valor >= 3) {
            data.cell.styles.fillColor = [239, 68, 68];
            data.cell.styles.textColor = [255, 255, 255];
          } else {
            data.cell.styles.fillColor = [255, 255, 255];
            data.cell.styles.textColor = [156, 163, 175];
          }
        }
      },
    });

    doc.save(
      `UsosPorEquipo_${temporadaActual?.nombre || "Temporada"}_${jornadaNombre}.pdf`
    );
  };

  //=========================================
  // PANTALLA DE CARGA
  //=========================================
  if (cargando || !horaMexico) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200 text-center max-w-sm w-full">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-500 border-t-transparent mx-auto mb-4"></div>
          <p className="text-lg font-bold text-slate-800">
            Cargando panel de administración...
          </p>
        </div>
      </div>
    );
  }

  //=========================================
  // SIN TEMPORADA ACTIVA
  //=========================================
  if (!temporadaActual) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200 text-center max-w-lg w-full">
          <h2 className="text-xl font-black text-slate-800 mb-2">
            No hay temporada activa
          </h2>
          <p className="text-slate-500 mb-5">
            Activa una temporada en Supabase para consultar el ranking Survivor.
          </p>
          <button
            onClick={cargarDatosIniciales}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl"
          >
            Volver a cargar
          </button>
        </div>
      </div>
    );
  }

  //=========================================
  // RENDER
  //=========================================
  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">

        {/* ENCABEZADO */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-3">
              <span className="text-indigo-600">⚽</span>
              Panel Admin Survivor
            </h1>
            <p className="text-slate-500 mt-1">
              Temporada:{" "}
              <strong className="text-indigo-700">
                {temporadaActual.nombre}
              </strong>
            </p>
            <p className="text-slate-500 text-sm">
              Gestión de rankings, reportes y auditoría de usos.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={abrirHistoricoPersonal}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl"
            >
              📚 Mi histórico
            </button>
            <a
              href="https://t.me/MiQuinielaLigaMXBot"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 bg-sky-500 hover:bg-sky-600 text-white text-sm font-bold rounded-xl"
            >
              ✈️ Bot de Telegram
            </a>
            <button
              onClick={cargarDatosIniciales}
              className="px-4 py-2.5 bg-white border border-slate-300 text-slate-700 text-sm font-bold rounded-xl hover:bg-slate-50"
            >
              ↻ Actualizar datos
            </button>
          </div>
        </div>

        {/* CONTROLES */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full lg:w-auto">
            <label className="text-sm font-bold text-slate-700 whitespace-nowrap">
              Filtrar vista:
            </label>

            <select
              value={jornadaSeleccionada}
              onChange={(e) =>
                setJornadaSeleccionada(
                  e.target.value === "general"
                    ? "general"
                    : Number(e.target.value)
                )
              }
              className="w-full sm:w-auto bg-slate-50 border border-slate-300 text-slate-800 text-sm rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-indigo-500 outline-none font-medium"
            >
              <option value="general">
                🏆 Ranking General (Acumulado)
              </option>

              <optgroup label="Jornadas de esta temporada">
                {jornadas.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.nombre}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="flex flex-wrap gap-2 w-full lg:w-auto">
            <button
              onClick={exportarRankingDetallado}
              className="flex-1 sm:flex-none px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl"
            >
              Exportar Ranking (JPG)
            </button>

            <button
              onClick={() =>
                exportarJPG(
                  reporteRef,
                  `Elecciones-${jornadaActualObj?.nombre || "Jornada"}`
                )
              }
              disabled={
                jornadaSeleccionada === "general" ||
                !jornadaEstaCerrada
              }
              className="flex-1 sm:flex-none px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-bold rounded-xl"
            >
              Exportar Elecciones (JPG)
            </button>

            <button
              onClick={exportarTablaUsosPDF}
              className="flex-1 sm:flex-none px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-sm font-bold rounded-xl"
            >
              Exportar Usos (PDF)
            </button>
          </div>
        </div>

        {/* RANKING */}
        <div
          ref={tablaRef}
          className="rounded-2xl border border-slate-200 shadow-sm overflow-hidden bg-white"
        >
          <div className="px-6 py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-xl font-black text-slate-900">
              {jornadaSeleccionada === "general"
                ? `Ranking General - ${temporadaActual.nombre}`
                : `Resultados: ${jornadaActualObj?.nombre || "Jornada"}`}
            </h2>

            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600">
              {ranking.length} Participantes{" "}
              {jornadaSeleccionada !== "general" && "(Activos)"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-black uppercase tracking-wider bg-slate-50 text-slate-500">
                  <th className="px-6 py-4 w-20 text-center">Pos</th>
                  <th className="px-6 py-4">Participante</th>
                  {jornadaSeleccionada !== "general" && (
                    <th className="px-6 py-4">Equipo Elegido</th>
                  )}
                  <th className="px-6 py-4 w-32 text-center">Puntos</th>
                  <th className="px-6 py-4 w-40 text-center">
                    Vidas Restantes
                  </th>
                </tr>
              </thead>

              <tbody>
                {ranking.length === 0 ? (
                  <tr>
                    <td
                      colSpan={jornadaSeleccionada !== "general" ? 5 : 4}
                      className="px-6 py-12 text-center font-medium text-slate-500"
                    >
                      {jornadaSeleccionada !== "general"
                        ? "No hay participantes activos en esta jornada."
                        : "No se encontraron registros."}
                    </td>
                  </tr>
                ) : (
                  ranking.map((fila, index) => {
                    const vidasRestantes = Math.max(0, 3 - fila.vidas);

                    return (
                      <tr
                        key={fila.usuario_id}
                        className="border-b border-slate-100"
                      >
                        <td className="px-6 py-4 text-center">
                          <span
                            className="inline-flex items-center justify-center w-8 h-8 rounded-full font-black text-sm"
                            style={{
                              backgroundColor:
                                index === 0
                                  ? "#fef9c3"
                                  : index === 1
                                  ? "#e2e8f0"
                                  : index === 2
                                  ? "#ffedd5"
                                  : "transparent",
                              color:
                                index === 0
                                  ? "#a16207"
                                  : index === 1
                                  ? "#334155"
                                  : index === 2
                                  ? "#9a3412"
                                  : "#64748b",
                            }}
                          >
                            {index + 1}
                          </span>
                        </td>

                        <td className="px-6 py-4 font-bold text-slate-800">
                          {fila.nombre}
                        </td>

                        {jornadaSeleccionada !== "general" && (
                          <td className="px-6 py-4 text-sm font-medium text-slate-600">
                            {!jornadaEstaCerrada ? (
                              <span className="text-slate-400 italic font-semibold">
                                🔒 Oculto hasta el cierre
                              </span>
                            ) : fila.equipoElegido === "Sin selección" ? (
                              <span className="font-bold italic text-red-600">
                                Sin selección
                              </span>
                            ) : (
                              fila.equipoElegido
                            )}
                          </td>
                        )}

                        <td className="px-6 py-4 text-center">
                          <div
                            className="text-lg font-black"
                            style={{
                              color: fila.tuvoInfraccion
                                ? "#dc2626"
                                : "#1e293b",
                            }}
                          >
                            {fila.puntos}
                          </div>

                          {fila.tuvoInfraccion && (
                            <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full border text-red-700 bg-red-100 border-red-200">
                              ⚠️ Penalizado
                            </span>
                          )}
                        </td>

                        <td className="px-6 py-4 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {[...Array(3)].map((_, i) => {
                              const estaLleno = i < vidasRestantes;

                              return (
                                <span
                                  key={i}
                                  className="text-2xl"
                                  style={{
                                    color: estaLleno
                                      ? "#ef4444"
                                      : "#cbd5e1",
                                    opacity: estaLleno ? 1 : 0.4,
                                  }}
                                >
                                  ❤️
                                </span>
                              );
                            })}
                          </div>

                          {fila.vidas >= 3 && (
                            <span className="text-xs font-bold block mt-1 text-red-600">
                              Eliminado
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* REPORTE DE ELECCIONES */}
        {jornadaSeleccionada !== "general" && (
          <div
            ref={reporteRef}
            className="rounded-2xl border border-slate-200 shadow-sm overflow-hidden bg-white"
          >
            <div className="px-6 py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-black text-slate-900">
                  Resumen de Elecciones: {jornadaActualObj?.nombre || ""}
                </h2>
                <p className="text-sm text-slate-500">
                  {temporadaActual.nombre}
                </p>
              </div>

              {!jornadaEstaCerrada && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border bg-amber-100 text-amber-800 border-amber-300">
                  🔒 Oculto hasta el cierre
                </span>
              )}
            </div>

            {!jornadaEstaCerrada ? (
              <div className="p-8 text-center bg-slate-50">
                <p className="font-medium text-slate-600">
                  🔒 Las elecciones de los participantes están ocultas por seguridad.
                </p>
              </div>
            ) : reporteJornada.length === 0 ? (
              <div className="p-8 text-center bg-amber-50 text-amber-800">
                No se registraron selecciones válidas en esta jornada.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-xs font-black uppercase tracking-wider bg-slate-50 text-slate-500">
                      <th className="px-6 py-4">Participante</th>
                      <th className="px-6 py-4 text-center">
                        Equipo Seleccionado
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {reporteJornada.map((fila, index) => (
                      <tr key={index}>
                        <td className="px-6 py-4 font-medium text-slate-800">
                          {fila.participante}
                        </td>

                        <td className="px-6 py-4 text-center">
                          {fila.seleccion === "Sin selección" ? (
                            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border bg-red-100 text-red-700 border-red-200">
                              Sin selección
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border bg-indigo-50 text-indigo-700 border-indigo-200">
                              {fila.seleccion}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* MATRIZ DE USOS POR EQUIPO */}
        <div
          ref={tablaUsosRef}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
        >
          <div className="px-6 py-5 border-b border-slate-100">
            <h2 className="text-xl font-black text-slate-900">
              Matriz de Usos por Equipo:{" "}
              {jornadaSeleccionada === "general"
                ? "General"
                : jornadaActualObj?.nombre}
            </h2>

            <p className="text-sm text-slate-500 mt-1">
              {temporadaActual.nombre} · Auditoría de la regla de máximo 3 usos por equipo.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-max">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-[10px] font-black uppercase tracking-wider">
                  <th className="px-3 py-3 sticky left-0 bg-slate-50 z-10 border-r border-slate-200 font-bold">
                    Equipo
                  </th>

                  {datosUsosEquipo.usuarios.map((usuario) => (
                    <th
                      key={usuario.id}
                      className="px-2 py-3 text-center min-w-[80px] font-semibold"
                    >
                      <div
                        className="truncate max-w-[100px]"
                        title={usuario.nombre}
                      >
                        {usuario.nombre}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {datosUsosEquipo.resultado.map((fila) => (
                  <tr
                    key={fila.equipo}
                    className="hover:bg-slate-50"
                  >
                    <td className="px-3 py-2 font-bold text-slate-800 text-xs sticky left-0 bg-white z-10 border-r border-slate-100">
                      {fila.equipo}
                    </td>

                    {fila.usosPorUsuario.map((uso) => {
                      let bgColor = "bg-white";
                      let textColor = "text-slate-300";
                      let displayValue = "-";

                      if (uso.cantidad === 1) {
                        bgColor = "bg-emerald-500";
                        textColor = "text-white";
                        displayValue = "1";
                      } else if (uso.cantidad === 2) {
                        bgColor = "bg-amber-400";
                        textColor = "text-slate-900";
                        displayValue = "2";
                      } else if (uso.cantidad >= 3) {
                        bgColor = "bg-red-500";
                        textColor = "text-white";
                        displayValue = uso.cantidad.toString();
                      }

                      return (
                        <td
                          key={uso.usuario_id}
                          className={`px-2 py-2 text-center font-bold text-xs ${bgColor} ${textColor}`}
                        >
                          {displayValue}
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {datosUsosEquipo.resultado.length === 0 && (
                  <tr>
                    <td
                      colSpan={datosUsosEquipo.usuarios.length + 1}
                      className="px-6 py-8 text-center text-slate-500"
                    >
                      Todavía no hay partidos registrados para esta temporada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* MODAL: HISTÓRICO PERSONAL */}
        {mostrarHistorico && (
          <div
            className="fixed inset-0 z-[100] bg-slate-950/60 p-3 sm:p-6 flex items-center justify-center"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMostrarHistorico(false);
            }}
          >
            <div className="bg-white w-full max-w-6xl max-h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
              <div className="px-5 sm:px-7 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900">Mi histórico Survivor</h2>
                  <p className="text-sm text-slate-500">Solo se muestran tus selecciones de jornadas cerradas.</p>
                </div>
                <button
                  onClick={() => setMostrarHistorico(false)}
                  className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-black"
                  aria-label="Cerrar histórico"
                >
                  ✕
                </button>
              </div>

              <div className="p-5 sm:p-7 overflow-y-auto">
                {cargandoHistorico ? (
                  <div className="py-12 text-center text-slate-600 font-semibold">Cargando tu histórico...</div>
                ) : errorHistorico ? (
                  <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700">{errorHistorico}</div>
                ) : (
                  <>
                    <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                        Temporada
                        <select
                          value={temporadaHistoricoSeleccionada}
                          onChange={(e) => setTemporadaHistoricoSeleccionada(e.target.value)}
                          className="border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-800"
                        >
                          <option value="todas">Todas las temporadas</option>
                          {temporadasHistorico.map((t) => (
                            <option key={t.id} value={String(t.id)}>{t.nombre}</option>
                          ))}
                        </select>
                      </label>
                      <div className="text-xs text-slate-500">Las vidas y los puntos se reinician por temporada.</div>
                    </div>

                    {(() => {
                      const filasVisibles = historicoPersonal.filter((f) =>
                        temporadaHistoricoSeleccionada === "todas" ||
                        String(f.temporadaId) === String(temporadaHistoricoSeleccionada)
                      );
                      return filasVisibles.length === 0 ? (
                        <div className="py-12 text-center bg-slate-50 rounded-xl text-slate-500">
                          No hay jornadas cerradas con histórico disponible.
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-slate-200">
                          <table className="w-full min-w-[900px] text-sm text-left">
                            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider">
                              <tr>
                                {temporadaHistoricoSeleccionada === "todas" && <th className="px-4 py-3">Temporada</th>}
                                <th className="px-4 py-3">Jornada</th>
                                <th className="px-4 py-3">Equipo elegido</th>
                                <th className="px-4 py-3">Rival</th>
                                <th className="px-4 py-3">Resultado</th>
                                <th className="px-4 py-3 text-center">Puntos</th>
                                <th className="px-4 py-3 text-center">Acumulado</th>
                                <th className="px-4 py-3 text-center">Vidas perdidas</th>
                                <th className="px-4 py-3 text-center">Vidas restantes</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {filasVisibles.map((fila) => (
                                <tr key={`${fila.temporadaId}-${fila.jornadaId}`} className="hover:bg-slate-50">
                                  {temporadaHistoricoSeleccionada === "todas" && <td className="px-4 py-3 font-semibold text-slate-700">{fila.temporada}</td>}
                                  <td className="px-4 py-3 font-semibold text-slate-800">{fila.jornada}</td>
                                  <td className="px-4 py-3">{fila.equipo}</td>
                                  <td className="px-4 py-3">{fila.rival}</td>
                                  <td className="px-4 py-3">
                                    <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold ${fila.estado === "Ganó" ? "bg-emerald-100 text-emerald-700" : fila.estado === "Empató" ? "bg-amber-100 text-amber-700" : fila.estado === "Perdió" || fila.perdioVida ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"}`}>
                                      {fila.estado}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-center font-bold">{fila.puntosJornada}</td>
                                  <td className="px-4 py-3 text-center font-black">{fila.puntosAcumulados}</td>
                                  <td className="px-4 py-3 text-center">{fila.vidasPerdidas}</td>
                                  <td className="px-4 py-3 text-center font-bold">{fila.vidasRestantes}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
