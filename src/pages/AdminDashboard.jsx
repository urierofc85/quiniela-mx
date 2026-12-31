import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../services/supabase";
import { obtenerHoraMexico } from "../services/horario";
import html2canvas from "html2canvas";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from "recharts";

export default function AdminDashboard() {
  const navigate = useNavigate();

  const [jornadaActiva, setJornadaActiva] = useState(null);
  const [participantes, setParticipantes] = useState(0);
  const [quinielasActivas, setQuinielasActivas] = useState(0);
  
  const [jornadas, setJornadas] = useState([]);
  const [jornadaSeleccionada, setJornadaSeleccionada] = useState("");

  const [datosGrafica, setDatosGrafica] = useState([]);
  const [ausentesQuiniela, setAusentesQuiniela] = useState([]);
  const [ausentesSurvivor, setAusentesSurvivor] = useState([]);

  const [rankingQuinielas, setRankingQuinielas] = useState([]);
  const [jornadasSecuenciales, setJornadasSecuenciales] = useState([]);
  // Jornadas elegidas para el reporte especial
  const [jornadasReporteSeleccionadas, setJornadasReporteSeleccionadas] = useState([]);
  const [modalReportePersonalizado, setModalReportePersonalizado] = useState(false);
  const [exportandoReporte, setExportandoReporte] = useState(false);

  // Reporte de ganadores por jornada de una temporada completa
  const [temporadas, setTemporadas] = useState([]);
  const [temporadaReporteId, setTemporadaReporteId] = useState("");
  const [modalReporteXJornada, setModalReporteXJornada] = useState(false);
  const [exportandoXJornada, setExportandoXJornada] = useState(false);

  const [cargando, setCargando] = useState(true);

  const [modalPDFAbierto, setModalPDFAbierto] = useState(false);
  const [jornadaParaPDF, setJornadaParaPDF] = useState("");
  const [exportandoPDF, setExportandoPDF] = useState(false);

  useEffect(() => {
    cargarDashboard();
  }, []);

  useEffect(() => {
    const validarSesion = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) navigate("/");
    };
    validarSesion();
  }, [navigate]);

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === "Escape" && modalPDFAbierto) {
        setModalPDFAbierto(false);
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [modalPDFAbierto]);

  const cerrarSesion = async () => {
    await supabase.auth.signOut();
    window.location.replace("/");
  };

  const esAdmin = (p) => {
    const rol = (p.rol || "").toLowerCase();
    const email = (p.email || "").toLowerCase();
    const nombre = (p.nombre_usuario || p.nombre || "").toLowerCase();
    return rol === "admin" || email.includes("admin") || nombre.includes("admin") || email.includes("root");
  };

  //---------------------------------------
  // CARGA DEL DASHBOARD: TEMPORADA Y PARTICIPANTES CONFIRMADOS
  //---------------------------------------
  const cargarDashboard = async () => {
    setCargando(true);
    const t0 = performance.now();

    try {
      const ahora = await obtenerHoraMexico();

      const fetchAllRows = async (tableName, columns) => {
        const allData = [];
        let from = 0;
        const pageSize = 1000;

        while (true) {
          const { data, error } = await supabase
            .from(tableName)
            .select(columns)
            .order("id", { ascending: false })
            .range(from, from + pageSize - 1);

          if (error) throw error;
          if (!data || data.length === 0) break;
          allData.push(...data);
          if (data.length < pageSize) break;
          from += pageSize;
        }
        return allData;
      };

      const [jornadasRes, perfilesRes, temporadasRes] = await Promise.all([
        supabase.from("jornadas")
          .select("id, nombre, activa, fecha_limite, temporada_id")
          .order("id", { ascending: true }),
        supabase.from("profiles")
          .select("id, nombre, nombre_usuario, email, rol, solo_survivor"),
        supabase.from("temporadas")
          .select("id, nombre, activa, fecha_inicio")
          .order("id", { ascending: false })
      ]);

      if (jornadasRes.error) throw jornadasRes.error;
      if (perfilesRes.error) throw perfilesRes.error;
      if (temporadasRes.error) throw temporadasRes.error;

      const jornadasData = jornadasRes.data || [];
      const perfilesData = perfilesRes.data || [];
      const temporadasData = temporadasRes.data || [];
      const temporadaActiva = temporadasData.find(t => t.activa === true) || null;

      let participacionesTemporada = [];
      let jornadasTemporadaActiva = [];
      let jornadaActivaData = null;

      if (temporadaActiva) {
        const { data: participaciones, error: errorParticipaciones } = await supabase
          .from("participacion_temporada")
          .select("usuario_id, modalidad, created_at")
          .eq("temporada_id", temporadaActiva.id);

        if (errorParticipaciones) throw errorParticipaciones;
        participacionesTemporada = participaciones || [];
        jornadasTemporadaActiva = jornadasData.filter(
          j => String(j.temporada_id) === String(temporadaActiva.id)
        );
        jornadaActivaData = jornadasTemporadaActiva.find(j => j.activa === true) || null;
      }

      const [todasQuinielas, todosSurvivor, todosPartidos] = await Promise.all([
        fetchAllRows("quinielas", "jornada_id, usuario_id, partido_id, pronostico"),
        fetchAllRows("survivor", "jornada_id, usuario_id, equipo"),
        fetchAllRows("partidos", "id, jornada_id, local, visitante, resultado, pospuesto")
      ]);

      setJornadas(jornadasData);
      setTemporadas(temporadasData);
      setJornadaActiva(jornadaActivaData ? { id: jornadaActivaData.id, nombre: jornadaActivaData.nombre } : null);
      setParticipantes(participacionesTemporada.filter(p => {
        const perfil = perfilesData.find(u => u.id === p.usuario_id);
        return perfil && !esAdmin(perfil);
      }).length);
      if (jornadaActivaData) setJornadaSeleccionada(jornadaActivaData.id);
      else setJornadaSeleccionada("");

      const resultados = procesarTodosLosDatos(
        jornadasData,
        jornadasTemporadaActiva,
        participacionesTemporada,
        perfilesData,
        todasQuinielas,
        todosSurvivor,
        todosPartidos,
        ahora,
        jornadaActivaData?.id
      );

      setDatosGrafica(resultados.datosGrafica);
      setRankingQuinielas(resultados.rankingQuinielas);
      setJornadasSecuenciales(resultados.jornadasSecuenciales);
      setAusentesQuiniela(resultados.ausentesQuiniela);
      setAusentesSurvivor(resultados.ausentesSurvivor);
      setQuinielasActivas(resultados.quinielasActivas);

      console.log(`⚡ Dashboard cargado en ${Math.round(performance.now() - t0)}ms`);
    } catch (error) {
      console.error("Error cargando dashboard:", error);
      alert("No se pudo cargar el Dashboard: " + (error.message || "Error desconocido"));
    } finally {
      setCargando(false);
    }
  };

  //---------------------------------------
  // PROCESAMIENTO: RANKING HISTÓRICO + PARTICIPACIÓN DE TEMPORADA ACTIVA
  //---------------------------------------
  const procesarTodosLosDatos = (
    todasJornadas,
    jornadasTemporadaActiva,
    participacionesTemporada,
    perfilesData,
    todasQuinielas,
    todosSurvivor,
    todosPartidos,
    ahora,
    idJornadaActiva
  ) => {
    const jornadasSecuenciales = (todasJornadas || []).map((jornada, index) => ({
      idSupabase: jornada.id,
      numero: index + 1,
      nombre: `J${index + 1}`
    }));

    // Se conserva el ranking histórico: usa el historial completo, sin mezclarlo
    // con el filtro de inscripción de la temporada activa.
    const usuariosConPicksSurvivorHistorico = new Set((todosSurvivor || []).map(s => s.usuario_id));
    const usuariosQueJueganSurvivorHistorico = new Set(
      (perfilesData || [])
        .filter(p => p.solo_survivor === true || usuariosConPicksSurvivorHistorico.has(p.id))
        .map(p => p.id)
    );

    const acumuladoHistorico = {};
    (perfilesData || []).forEach(usuario => {
      if (esAdmin(usuario)) return;
      acumuladoHistorico[usuario.id] = {
        usuario_id: usuario.id,
        nombre: usuario.nombre_usuario || usuario.nombre || "Sin nombre",
        totalAciertos: 0,
        vidas: 0,
        quinielasEnviadas: 0,
        survivorEnviados: 0,
        aciertosPorJornada: {},
        soloSurvivor: usuario.solo_survivor === true
      };
      jornadasSecuenciales.forEach(j => {
        acumuladoHistorico[usuario.id].aciertosPorJornada[j.numero] = 0;
      });
    });

    const seleccionesHistoricasPorUsuarioEquipo = {};
    (todosSurvivor || []).forEach(s => {
      if (!s.equipo || !String(s.equipo).trim()) return;
      if (!seleccionesHistoricasPorUsuarioEquipo[s.usuario_id]) seleccionesHistoricasPorUsuarioEquipo[s.usuario_id] = {};
      const baseTeam = String(s.equipo).split(" (vs ")[0].trim().toLowerCase();
      if (!seleccionesHistoricasPorUsuarioEquipo[s.usuario_id][baseTeam]) seleccionesHistoricasPorUsuarioEquipo[s.usuario_id][baseTeam] = [];
      seleccionesHistoricasPorUsuarioEquipo[s.usuario_id][baseTeam].push(s);
    });

    const infraccionesHistoricas = new Set();
    Object.keys(seleccionesHistoricasPorUsuarioEquipo).forEach(userId => {
      Object.keys(seleccionesHistoricasPorUsuarioEquipo[userId]).forEach(team => {
        const selecciones = seleccionesHistoricasPorUsuarioEquipo[userId][team]
          .sort((a, b) => Number(a.jornada_id) - Number(b.jornada_id));
        for (let i = 3; i < selecciones.length; i++) {
          infraccionesHistoricas.add(`${userId}_${selecciones[i].jornada_id}`);
        }
      });
    });

    (todasJornadas || []).forEach(jornada => {
      const secNum = jornadasSecuenciales.find(j => String(j.idSupabase) === String(jornada.id))?.numero;
      const cerrada = (jornada.fecha_limite && ahora > new Date(jornada.fecha_limite)) || jornada.activa === false;
      const partidos = (todosPartidos || []).filter(p => String(p.jornada_id) === String(jornada.id) && !p.pospuesto);
      const quinielas = (todasQuinielas || []).filter(q => String(q.jornada_id) === String(jornada.id));
      const survivor = (todosSurvivor || []).filter(s => String(s.jornada_id) === String(jornada.id));

      (perfilesData || []).forEach(usuario => {
        if (esAdmin(usuario)) return;
        const reg = acumuladoHistorico[usuario.id];
        if (!reg) return;

        if (usuariosQueJueganSurvivorHistorico.has(usuario.id)) {
          const seleccion = survivor.find(s => s.usuario_id === usuario.id);
          if (seleccion?.equipo && String(seleccion.equipo).trim()) {
            reg.survivorEnviados++;
            if (cerrada) {
              const partes = String(seleccion.equipo).split(" (vs ");
              const equipo = partes[0].trim().toLowerCase();
              const rival = partes.length > 1 ? partes[1].replace(")", "").trim().toLowerCase() : null;
              const partido = partidos.find(p => {
                const local = String(p.local || "").trim().toLowerCase();
                const visita = String(p.visitante || "").trim().toLowerCase();
                const esLocal = local === equipo;
                const esVisita = visita === equipo;
                if (!esLocal && !esVisita) return false;
                return !rival || (esLocal && visita === rival) || (esVisita && local === rival);
              });
              if (partido?.resultado) {
                const esLocal = String(partido.local || "").trim().toLowerCase() === equipo;
                const perdio = infraccionesHistoricas.has(`${usuario.id}_${jornada.id}`) ||
                  (esLocal ? partido.resultado === "V" : partido.resultado === "L");
                if (perdio && reg.vidas < 3) reg.vidas++;
              }
            }
          } else if (cerrada && reg.vidas < 3) {
            reg.vidas++;
          }
        }

        if (reg.soloSurvivor) return;
        const quinielasUsuario = quinielas.filter(q => q.usuario_id === usuario.id);
        if (quinielasUsuario.length) {
          reg.quinielasEnviadas++;
          quinielasUsuario.forEach(q => {
            const partido = partidos.find(p => String(p.id) === String(q.partido_id));
            if (partido?.resultado && q.pronostico === partido.resultado) {
              if (secNum) reg.aciertosPorJornada[secNum] = (reg.aciertosPorJornada[secNum] || 0) + 1;
              reg.totalAciertos++;
            }
          });
        }
      });
    });

    const rankingQuinielas = Object.values(acumuladoHistorico)
      .filter(u => !u.soloSurvivor)
      .sort((a, b) => {
        if (b.totalAciertos !== a.totalAciertos) return b.totalAciertos - a.totalAciertos;
        if (a.vidas !== b.vidas) return a.vidas - b.vidas;
        return a.nombre.localeCompare(b.nombre);
      });

    // Inscripciones confirmadas únicamente de la temporada activa.
    const perfilPorId = new Map((perfilesData || []).map(p => [String(p.id), p]));
    const participantes = (participacionesTemporada || [])
      .map(p => ({
        ...p,
        perfil: perfilPorId.get(String(p.usuario_id)),
        createdMs: p.created_at ? new Date(p.created_at).getTime() : 0
      }))
      .filter(p => p.perfil && !esAdmin(p.perfil));

    const participantesQuiniela = participantes.filter(p => p.modalidad === "ambas" || p.modalidad === "quiniela");
    const participantesSurvivor = participantes.filter(p => p.modalidad === "ambas" || p.modalidad === "survivor");
    const idsQuiniela = new Set(participantesQuiniela.map(p => String(p.usuario_id)));
    const idsSurvivor = new Set(participantesSurvivor.map(p => String(p.usuario_id)));

    const jornadasTemporada = [...(jornadasTemporadaActiva || [])].sort((a, b) => Number(a.id) - Number(b.id));
    const datosGrafica = jornadasTemporada.map(jornada => {
      const quinielasSet = new Set((todasQuinielas || [])
        .filter(q => String(q.jornada_id) === String(jornada.id) && idsQuiniela.has(String(q.usuario_id)))
        .map(q => String(q.usuario_id)));
      const survivorSet = new Set((todosSurvivor || [])
        .filter(s => String(s.jornada_id) === String(jornada.id) && idsSurvivor.has(String(s.usuario_id)) && s.equipo && String(s.equipo).trim())
        .map(s => String(s.usuario_id)));
      return {
        nombre: jornada.nombre || `J${jornada.id}`,
        quinielas: quinielasSet.size,
        survivor: survivorSet.size
      };
    });

    let ausentesQuiniela = [];
    let ausentesSurvivor = [];
    let quinielasActivas = 0;

    if (idJornadaActiva) {
      const jornadaActual = jornadasTemporada.find(j => String(j.id) === String(idJornadaActiva));
      const quinielasActuales = (todasQuinielas || []).filter(q => String(q.jornada_id) === String(idJornadaActiva));
      const quinielaActualSet = new Set(quinielasActuales.map(q => String(q.usuario_id)));
      const survivorActualSet = new Set((todosSurvivor || [])
        .filter(s => String(s.jornada_id) === String(idJornadaActiva) && s.equipo && String(s.equipo).trim())
        .map(s => String(s.usuario_id)));

      quinielasActivas = [...quinielaActualSet].filter(id => idsQuiniela.has(id)).length;

      // Faltantes de Quiniela: solo confirmados en esta temporada y habilitados
      // para Quiniela. Las jornadas anteriores a su inscripción no cuentan.
      ausentesQuiniela = participantesQuiniela
        .filter(p => !quinielaActualSet.has(String(p.usuario_id)))
        .map(p => {
          const perfil = p.perfil;
          const jornadasElegiblesCerradas = jornadasTemporada.filter(j => {
            const limite = j.fecha_limite ? new Date(j.fecha_limite).getTime() : 0;
            const cerrada = (limite && ahora > limite) || j.activa === false;
            return cerrada && (!p.createdMs || !limite || limite >= p.createdMs);
          });
          const enviadas = new Set((todasQuinielas || [])
            .filter(q => String(q.usuario_id) === String(p.usuario_id) && jornadasTemporada.some(j => String(j.id) === String(q.jornada_id)))
            .map(q => String(q.jornada_id)));
          const faltas = Math.max(0, jornadasElegiblesCerradas.filter(j => !enviadas.has(String(j.id))).length);
          return {
            ...perfil,
            motivo: faltas > 1 ? `Inactivo (faltó ${faltas} jornadas)` : "Falta en jornada actual",
            tipo: faltas > 1 ? "inactivo" : "normal"
          };
        });

      // Calcular vidas de Survivor desde cero para la temporada activa. No se
      // penalizan jornadas cerradas antes de que el usuario confirmara.
      const vidasPorUsuario = new Map(participantesSurvivor.map(p => [String(p.usuario_id), 0]));
      const seleccionesTemporada = (todosSurvivor || []).filter(s =>
        idsSurvivor.has(String(s.usuario_id)) && jornadasTemporada.some(j => String(j.id) === String(s.jornada_id))
      );

      const infraccionesTemporada = new Set();
      const seleccionesPorUsuarioEquipo = {};
      seleccionesTemporada.forEach(s => {
        if (!s.equipo || !String(s.equipo).trim()) return;
        const participacion = participantesSurvivor.find(p => String(p.usuario_id) === String(s.usuario_id));
        const jornada = jornadasTemporada.find(j => String(j.id) === String(s.jornada_id));
        const limite = jornada?.fecha_limite ? new Date(jornada.fecha_limite).getTime() : 0;
        if (participacion?.createdMs && limite && limite < participacion.createdMs) return;
        const equipo = String(s.equipo).split(" (vs ")[0].trim().toLowerCase();
        const key = `${s.usuario_id}_${equipo}`;
        if (!seleccionesPorUsuarioEquipo[key]) seleccionesPorUsuarioEquipo[key] = [];
        seleccionesPorUsuarioEquipo[key].push(s);
      });
      Object.values(seleccionesPorUsuarioEquipo).forEach(selecciones => {
        selecciones.sort((a, b) => Number(a.jornada_id) - Number(b.jornada_id));
        for (let i = 3; i < selecciones.length; i++) {
          infraccionesTemporada.add(`${selecciones[i].usuario_id}_${selecciones[i].jornada_id}`);
        }
      });

      jornadasTemporada.forEach(jornada => {
        const limite = jornada.fecha_limite ? new Date(jornada.fecha_limite).getTime() : 0;
        const cerrada = (limite && ahora > limite) || jornada.activa === false;
        if (!cerrada) return;

        const partidos = (todosPartidos || []).filter(p => String(p.jornada_id) === String(jornada.id) && !p.pospuesto);
        participantesSurvivor.forEach(p => {
          if (p.createdMs && limite && limite < p.createdMs) return;
          const userId = String(p.usuario_id);
          const seleccion = seleccionesTemporada.find(s => String(s.usuario_id) === userId && String(s.jornada_id) === String(jornada.id));
          let perdio = false;
          if (!seleccion?.equipo || !String(seleccion.equipo).trim()) {
            perdio = true;
          } else {
            const partes = String(seleccion.equipo).split(" (vs ");
            const equipo = partes[0].trim().toLowerCase();
            const rival = partes.length > 1 ? partes[1].replace(")", "").trim().toLowerCase() : null;
            const partido = partidos.find(part => {
              const local = String(part.local || "").trim().toLowerCase();
              const visita = String(part.visitante || "").trim().toLowerCase();
              const esLocal = local === equipo;
              const esVisita = visita === equipo;
              if (!esLocal && !esVisita) return false;
              return !rival || (esLocal && visita === rival) || (esVisita && local === rival);
            });
            if (partido?.resultado) {
              const esLocal = String(partido.local || "").trim().toLowerCase() === equipo;
              perdio = infraccionesTemporada.has(`${userId}_${jornada.id}`) ||
                (esLocal ? partido.resultado === "V" : partido.resultado === "L");
            }
          }
          if (perdio) vidasPorUsuario.set(userId, Math.min(3, (vidasPorUsuario.get(userId) || 0) + 1));
        });
      });

      ausentesSurvivor = participantesSurvivor
        .filter(p => !survivorActualSet.has(String(p.usuario_id)))
        .map(p => {
          const vidas = vidasPorUsuario.get(String(p.usuario_id)) || 0;
          if (vidas >= 3) return null;
          let motivo = "Falta en jornada actual";
          let tipo = "normal";
          if (vidas === 2) {
            tipo = "eliminado";
            motivo = "⚠️ ¡AL BORDE! (Lleva 2 vidas perdidas)";
          } else if (vidas > 0) {
            motivo = `Falta en jornada actual (Lleva ${vidas} vida(s) perdida(s))`;
          }
          return { ...p.perfil, motivo, tipo };
        })
        .filter(Boolean);
    }

    return {
      rankingQuinielas,
      jornadasSecuenciales,
      datosGrafica,
      ausentesQuiniela,
      ausentesSurvivor,
      quinielasActivas
    };
  };

  const getNombreUsuario = (p) => {
    return p.nombre_usuario || p.nombre || (p.email ? p.email.split('@')[0] : 'Usuario');
  };

  //---------------------------------------
  // EXPORTAR A IMAGEN (JPEG)
  //---------------------------------------
  const exportarImagen = async () => {
    try {
      const rankingOrdenado = [...rankingQuinielas].sort((a, b) => {
        if (b.totalAciertos !== a.totalAciertos) return b.totalAciertos - a.totalAciertos;
        return a.nombre.localeCompare(b.nombre);
      });

      const liderScore = rankingOrdenado.length > 0 ? rankingOrdenado[0].totalAciertos : 0;

      const contenedorTemp = document.createElement('div');
      contenedorTemp.style.position = 'fixed';
      contenedorTemp.style.top = '0';
      contenedorTemp.style.left = '0';
      contenedorTemp.style.width = '1400px';
      contenedorTemp.style.background = 'white';
      contenedorTemp.style.padding = '40px';
      contenedorTemp.style.boxShadow = '0 0 20px rgba(0,0,0,0.1)';
      contenedorTemp.style.zIndex = '9999';
      
      const titulo = document.createElement('h2');
      titulo.textContent = '🏆 Ranking General Acumulado - Quinielas';
      titulo.style.fontSize = '28px';
      titulo.style.fontWeight = 'bold';
      titulo.style.marginBottom = '20px';
      titulo.style.textAlign = 'center';
      contenedorTemp.appendChild(titulo);

      const tabla = document.createElement('table');
      tabla.style.width = '100%';
      tabla.style.borderCollapse = 'collapse';
      tabla.style.fontSize = '13px';

      const thead = document.createElement('thead');
      let encabezadosHTML = `
        <tr style="background-color: #16a34a; color: white;">
          <th style="border: 1px solid #15803d; padding: 8px; text-align: center; width: 50px;">Pos</th>
          <th style="border: 1px solid #15803d; padding: 8px; text-align: left; width: 150px;">Usuario</th>
      `;

      jornadasSecuenciales.forEach(jornadaSec => {
        encabezadosHTML += `<th style="border: 1px solid #15803d; padding: 8px; text-align: center; width: 50px;">${jornadaSec.nombre}</th>`;
      });
      encabezadosHTML += `<th style="border: 1px solid #15803d; padding: 8px; text-align: center; width: 70px; background-color: #15803d; font-weight: bold;">TOTAL</th></tr>`;
      thead.innerHTML = encabezadosHTML;
      tabla.appendChild(thead);

      const tbody = document.createElement('tbody');
      
      rankingOrdenado.forEach((fila, index) => {
        const pos = index + 1;
        let bgColor = '#ffffff';
        let textColor = '#000000';
        let fontWeight = 'normal';

        if (pos === 1) {
          bgColor = '#22c55e'; textColor = '#ffffff'; fontWeight = 'bold';
        } else if (pos === 2) {
          bgColor = '#eab308'; textColor = '#000000'; fontWeight = 'bold';
        } else if (pos === 3) {
          bgColor = '#f97316'; textColor = '#ffffff'; fontWeight = 'bold';
        } else if (pos === 4) {
          bgColor = '#3b82f6'; textColor = '#ffffff'; fontWeight = 'bold';
        } else if (pos === 5) {
          bgColor = '#8b5cf6'; textColor = '#ffffff'; fontWeight = 'bold';
        }

        if (liderScore - fila.totalAciertos > 11) {
          bgColor = '#ef4444'; textColor = '#ffffff'; fontWeight = 'bold';
        }

        const tr = document.createElement('tr');
        tr.style.backgroundColor = bgColor;
        tr.style.color = textColor;

        let filaHTML = `
          <td style="border: 1px solid rgba(156, 163, 175, 0.5); padding: 8px; text-align: center; font-weight: ${fontWeight};">${pos}</td>
          <td style="border: 1px solid rgba(156, 163, 175, 0.5); padding: 8px; font-weight: ${fontWeight};">${fila.nombre}</td>
        `;

        jornadasSecuenciales.forEach(jornadaSec => {
          const aciertos = fila.aciertosPorJornada[jornadaSec.numero] || 0;
          filaHTML += `<td style="border: 1px solid rgba(156, 163, 175, 0.5); padding: 8px; text-align: center;">${aciertos}</td>`;
        });
        
        filaHTML += `<td style="border: 1px solid rgba(156, 163, 175, 0.5); padding: 8px; text-align: center; font-weight: bold; background-color: rgba(0,0,0,0.1);">${fila.totalAciertos}</td></tr>`;
        tr.innerHTML = filaHTML;
        tbody.appendChild(tr);
      });

      tabla.appendChild(tbody);
      contenedorTemp.appendChild(tabla);

      document.body.appendChild(contenedorTemp);
      await new Promise(resolve => setTimeout(resolve, 100));

      const canvas = await html2canvas(contenedorTemp, {
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false,
        useCORS: true,
        allowTaint: true,
      });

      document.body.removeChild(contenedorTemp);

      const imagenData = canvas.toDataURL("image/jpeg", 0.95);
      const link = document.createElement("a");
      link.download = `Ranking_General_Quinielas.jpg`;
      link.href = imagenData;
      link.click();
      
    } catch (error) {
      console.error("Error al exportar:", error);
      alert("Error al generar la imagen: " + error.message);
    }
  };

  //---------------------------------------
  // MODAL PDF
  //---------------------------------------
  const abrirModalPDF = () => {
    const preSeleccion = jornadaActiva?.id || (jornadas.length > 0 ? jornadas[0].id : "");
    setJornadaParaPDF(preSeleccion);
    setModalPDFAbierto(true);
  };

  //---------------------------------------
  // EXPORTAR PDF
  //---------------------------------------
  const exportarPDF = async (jornadaId) => {
    if (!jornadaId) {
      alert("Selecciona una jornada.");
      return;
    }

    setExportandoPDF(true);

    try {
      const { default: jsPDF } = await import("jspdf");
      const { default: autoTable } = await import("jspdf-autotable");

      const { data: jornadaActivaPDF } = await supabase.from("jornadas").select("*").eq("id", jornadaId).single();
      
      const { data: partidos } = await supabase
        .from("partidos")
        .select("id, local, visitante, resultado, pospuesto")
        .eq("jornada_id", jornadaId)
        .order("id");
        
      const { data: quinielasData } = await supabase.from("quinielas").select("usuario_id, partido_id, pronostico").eq("jornada_id", jornadaId);
      const { data: perfiles } = await supabase.from("profiles").select("id, nombre, nombre_usuario, nombre_completo");

      let usuarios = [...new Set(quinielasData?.map(q => q.usuario_id) || [])];

      if (usuarios.length === 0) {
        alert("⚠️ No hay quinielas registradas para esta jornada.");
        setExportandoPDF(false);
        return;
      }

      const usuariosConPuntajes = usuarios.map(usuarioId => {
        let aciertos = 0;
        const pronosticosUsuario = {};
        
        (partidos || []).forEach(partido => {
          const pronostico = quinielasData?.find(q => Number(q.partido_id) === Number(partido.id) && q.usuario_id === usuarioId);
          
          if (pronostico) {
            pronosticosUsuario[partido.id] = pronostico.pronostico;
            if (partido.resultado && pronostico.pronostico === partido.resultado) {
              aciertos++;
            }
          } else {
            pronosticosUsuario[partido.id] = "-";
          }
        });
        
        return { usuarioId, aciertos, pronosticosUsuario };
      });

      usuariosConPuntajes.sort((a, b) => b.aciertos - a.aciertos);

      const posiciones = {};
      usuariosConPuntajes.forEach((u, index) => {
        if (index === 0) {
          posiciones[u.usuarioId] = 1;
        } else {
          const prev = usuariosConPuntajes[index - 1];
          if (u.aciertos === prev.aciertos) {
            posiciones[u.usuarioId] = posiciones[prev.usuarioId];
          } else {
            posiciones[u.usuarioId] = index + 1;
          }
        }
      });

      const columnasDef = [
        { header: "Pos", dataKey: "pos" },
        { header: "Usuario", dataKey: "usuario" },
        ...(partidos || []).map(p => ({ header: `${p.local} vs ${p.visitante}`, dataKey: `p_${p.id}` })),
        { header: "Total", dataKey: "total" }
      ];

      const head = [columnasDef.map(col => col.header)];

      const body = usuariosConPuntajes.map(u => {
        const perfil = perfiles?.find(p => p.id === u.usuarioId);
        let nombre = perfil?.nombre_usuario || perfil?.nombre || perfil?.nombre_completo || u.usuarioId;
        
        if (nombre && nombre.length > 15) {
          nombre = nombre.substring(0, 14) + "..";
        }
        
        const row = {
          pos: `#${posiciones[u.usuarioId]}`,
          usuario: nombre,
          total: u.aciertos
        };
        
        (partidos || []).forEach(p => {
          row[`p_${p.id}`] = u.pronosticosUsuario[p.id] || "-";
        });
        
        return columnasDef.map(col => row[col.dataKey]);
      });

      const doc = new jsPDF("landscape", "mm", "a4");

      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(34, 197, 94);
      doc.text(`Quinielas - ${jornadaActivaPDF?.nombre || 'Jornada'}`, 14, 12);

      doc.setFontSize(8);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(100, 100, 100);
      doc.text(`Generado: ${new Date().toLocaleDateString('es-MX')}`, 14, 17);

      autoTable(doc, {
        head: head,
        body: body,
        startY: 20,
        theme: "grid",
        styles: {
          fontSize: 5,
          halign: "center",
          valign: "middle",
          cellPadding: 0.5,
          lineColor: [200, 200, 200],
          lineWidth: 0.1,
        },
        headStyles: {
          fillColor: [34, 197, 94],
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 5,
          halign: "center",
          cellPadding: 0.5,
        },
        columnStyles: {
          0: { halign: "center", fontStyle: "bold", fillColor: [240, 240, 240], cellWidth: 12 },
          1: { halign: "left", fontStyle: "bold", fillColor: [240, 240, 240], cellWidth: 35 },
        },
        didParseCell: (data) => {
          if (data.section === "body" && data.column.index === columnasDef.length - 1) {
            data.cell.styles.fillColor = [220, 252, 231];
            data.cell.styles.fontStyle = "bold";
            data.cell.styles.textColor = [22, 101, 52];
            data.cell.styles.fontSize = 6;
            return;
          }

          if (data.section === "body" && data.column.index >= 2 && data.column.index < columnasDef.length - 1) {
            const colDataKey = columnasDef[data.column.index].dataKey;
            const partidoId = Number(colDataKey.replace('p_', ''));
            const partido = partidos?.find(p => p.id === partidoId);
            
            if (partido && partido.resultado && data.cell.raw === partido.resultado) {
              data.cell.styles.textColor = [0, 128, 0];
              data.cell.styles.fontStyle = "bold";
              data.cell.styles.fillColor = [240, 253, 244];
            }
          }
        },
        margin: { top: 20, left: 5, right: 5, bottom: 5 },
      });

      doc.save(`Quinielas_${jornadaActivaPDF?.nombre || 'Jornada'}.pdf`);
      setModalPDFAbierto(false);
    } catch (error) {
      console.error("Error al exportar PDF:", error);
      alert("Error al generar el PDF: " + error.message);
    } finally {
      setExportandoPDF(false);
    }
  };

  //---------------------------------------
  // REPORTE POR JORNADAS SELECCIONADAS
  //---------------------------------------

  const cambiarJornadaReporte = (id) => {
    const idTexto = String(id);

    setJornadasReporteSeleccionadas((prev) =>
      prev.includes(idTexto)
        ? prev.filter((jornadaId) => jornadaId !== idTexto)
        : [...prev, idTexto]
    );
  };

  const seleccionarTodasJornadasReporte = () => {
    setJornadasReporteSeleccionadas(jornadas.map((jornada) => String(jornada.id)));
  };

  const limpiarJornadasReporte = () => {
    setJornadasReporteSeleccionadas([]);
  };

  const jornadasDelReporte = jornadasSecuenciales
    .filter((jornada) =>
      jornadasReporteSeleccionadas.includes(String(jornada.idSupabase))
    )
    .map((jornada) => {
      const jornadaOriginal = jornadas.find(
        (item) => String(item.id) === String(jornada.idSupabase)
      );

      return {
        ...jornada,
        nombre: jornadaOriginal?.nombre || jornada.nombre
      };
    });

  const rankingReporte = rankingQuinielas
    .map((usuario) => {
      const detalleJornadas = {};
      let totalSeleccionado = 0;

      jornadasDelReporte.forEach((jornada) => {
        const aciertos = usuario.aciertosPorJornada[jornada.numero] || 0;
        detalleJornadas[jornada.idSupabase] = aciertos;
        totalSeleccionado += aciertos;
      });

      return {
        ...usuario,
        detalleJornadas,
        totalSeleccionado
      };
    })
    .sort((a, b) => {
      if (b.totalSeleccionado !== a.totalSeleccionado) {
        return b.totalSeleccionado - a.totalSeleccionado;
      }
      return a.nombre.localeCompare(b.nombre);
    });

  const ganadoresPorJornada = jornadasDelReporte.map((jornada) => {
    const mayorAcierto = Math.max(
      0,
      ...rankingReporte.map(
        (usuario) => usuario.detalleJornadas[jornada.idSupabase] || 0
      )
    );

    return {
      ...jornada,
      mayorAcierto,
      ganadores: rankingReporte.filter(
        (usuario) =>
          mayorAcierto > 0 &&
          (usuario.detalleJornadas[jornada.idSupabase] || 0) === mayorAcierto
      )
    };
  });

  const mayorTotalReporte = rankingReporte.length > 0
    ? rankingReporte[0].totalSeleccionado
    : 0;

  const ganadoresGeneralesReporte = rankingReporte.filter(
    (usuario) => mayorTotalReporte > 0 && usuario.totalSeleccionado === mayorTotalReporte
  );

  const exportarReportePersonalizadoJPG = async () => {
    if (jornadasDelReporte.length === 0) {
      alert("Selecciona al menos una jornada.");
      return;
    }

    setExportandoReporte(true);
    let contenedor = null;
    const escaparHTML = (valor) => String(valor ?? "").replace(/[&<>"']/g, (caracter) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[caracter]));

    try {
      contenedor = document.createElement("div");
      contenedor.style.cssText = "position:fixed;left:-10000px;top:0;width:1200px;padding:36px;background:#fff;color:#111827;font-family:Arial,sans-serif;z-index:-1;";

      const encabezados = jornadasDelReporte.map(j => `<th style="border:1px solid #d1d5db;padding:10px;background:#1f2937;color:white;">${escaparHTML(j.nombre)}</th>`).join("");
      const filas = rankingReporte.map((usuario, index) => `
        <tr style="background:${index === 0 ? "#dcfce7" : "#fff"};">
          <td style="border:1px solid #d1d5db;padding:9px;text-align:center;">${index + 1}</td>
          <td style="border:1px solid #d1d5db;padding:9px;font-weight:600;">${escaparHTML(usuario.nombre)}</td>
          ${jornadasDelReporte.map(j => `<td style="border:1px solid #d1d5db;padding:9px;text-align:center;">${usuario.detalleJornadas[j.idSupabase] || 0}</td>`).join("")}
          <td style="border:1px solid #d1d5db;padding:9px;text-align:center;font-weight:bold;background:#f0fdf4;">${usuario.totalSeleccionado}</td>
        </tr>`).join("");

      const ganadoresJornadaHTML = ganadoresPorJornada.map(j => `
        <div style="border:1px solid #d1d5db;border-radius:8px;padding:12px;margin:8px;min-width:190px;">
          <strong>${escaparHTML(j.nombre)}</strong><div style="font-size:22px;font-weight:bold;color:#15803d;margin:8px 0;">${j.mayorAcierto} aciertos</div>
          <div>${j.ganadores.length ? j.ganadores.map(u => escaparHTML(u.nombre)).join(", ") : "Sin aciertos registrados"}</div>
        </div>`).join("");

      contenedor.innerHTML = `
        <h1 style="font-size:30px;text-align:center;margin:0 0 8px;">Reporte personalizado de quinielas</h1>
        <p style="text-align:center;color:#4b5563;margin:0 0 24px;">Jornadas: ${jornadasDelReporte.map(j => escaparHTML(j.nombre)).join(" · ")}</p>
        <h2 style="font-size:20px;margin:20px 0 8px;">Ganadores por jornada</h2>
        <div style="display:flex;flex-wrap:wrap;">${ganadoresJornadaHTML}</div>
        <h2 style="font-size:20px;margin:24px 0 8px;">Ranking acumulado</h2>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <thead><tr><th style="border:1px solid #d1d5db;padding:10px;background:#1f2937;color:white;">Pos.</th><th style="border:1px solid #d1d5db;padding:10px;background:#1f2937;color:white;text-align:left;">Participante</th>${encabezados}<th style="border:1px solid #d1d5db;padding:10px;background:#15803d;color:white;">TOTAL</th></tr></thead>
          <tbody>${filas}</tbody>
        </table>
        <p style="margin-top:18px;font-size:16px;"><strong>Ganador(es) general(es):</strong> ${ganadoresGeneralesReporte.length ? ganadoresGeneralesReporte.map(u => escaparHTML(u.nombre)).join(", ") : "Sin aciertos registrados"} ${mayorTotalReporte > 0 ? `(${mayorTotalReporte} aciertos)` : ""}</p>`;

      document.body.appendChild(contenedor);
      await new Promise(resolve => setTimeout(resolve, 100));
      const canvas = await html2canvas(contenedor, { scale: 2, backgroundColor: "#ffffff", logging: false });
      const enlace = document.createElement("a");
      enlace.download = "Reporte_Personalizado_Quinielas.jpg";
      enlace.href = canvas.toDataURL("image/jpeg", 0.95);
      enlace.click();
      setModalReportePersonalizado(false);
    } catch (error) {
      console.error("Error al exportar reporte personalizado:", error);
      alert("No se pudo generar el JPG: " + error.message);
    } finally {
      if (contenedor?.parentNode) contenedor.parentNode.removeChild(contenedor);
      setExportandoReporte(false);
    }
  };

  //---------------------------------------
  // REPORTE X JORNADA: GANADORES DE QUINIELA POR TEMPORADA
  //---------------------------------------
  const abrirModalReporteXJornada = () => {
    if (temporadas.length === 0) {
      alert("No hay temporadas registradas en Supabase.");
      return;
    }
    const temporadaActiva = temporadas.find(t => t.activa === true);
    setTemporadaReporteId(String(temporadaActiva?.id ?? temporadas[0].id));
    setModalReporteXJornada(true);
  };

  const exportarReporteXJornadaJPG = async () => {
    if (!temporadaReporteId) {
      alert("Selecciona una temporada.");
      return;
    }

    setExportandoXJornada(true);
    let contenedor = null;
    const escaparHTML = (valor) => String(valor ?? "").replace(/[&<>"']/g, caracter => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[caracter]));

    try {
      const temporada = temporadas.find(t => String(t.id) === String(temporadaReporteId));
      const { data: jornadasTemporada, error: errorJornadas } = await supabase
        .from("jornadas")
        .select("id, nombre, temporada_id")
        .eq("temporada_id", Number(temporadaReporteId))
        .order("id", { ascending: true });

      if (errorJornadas) throw errorJornadas;
      if (!jornadasTemporada?.length) {
        alert("La temporada seleccionada todavía no tiene jornadas.");
        return;
      }

      const cargarTodasLasFilas = async (crearConsulta) => {
        const filas = [];
        let desde = 0;
        const tamano = 1000;
        while (true) {
          const { data, error } = await crearConsulta().range(desde, desde + tamano - 1);
          if (error) throw error;
          filas.push(...(data || []));
          if (!data || data.length < tamano) break;
          desde += tamano;
        }
        return filas;
      };

      const [partidosTemporada, quinielasTemporada, perfilesRes] = await Promise.all([
        cargarTodasLasFilas(() => supabase.from("partidos").select("id, jornada_id, local, visitante, resultado, pospuesto").in("jornada_id", jornadasTemporada.map(j => j.id)).order("id", { ascending: true })),
        cargarTodasLasFilas(() => supabase.from("quinielas").select("jornada_id, usuario_id, partido_id, pronostico").in("jornada_id", jornadasTemporada.map(j => j.id)).order("partido_id", { ascending: true })),
        supabase.from("profiles").select("id, nombre, nombre_usuario, nombre_completo, email, rol, solo_survivor")
      ]);
      if (perfilesRes.error) throw perfilesRes.error;

      const perfiles = (perfilesRes.data || []).filter(p => !esAdmin(p) && p.solo_survivor !== true);
      const nombrePorId = Object.fromEntries(perfiles.map(p => [p.id, getNombreUsuario(p) || p.nombre_completo || "Usuario"]));
      const resumen = jornadasTemporada.map(jornada => {
        const partidos = (partidosTemporada || []).filter(p => String(p.jornada_id) === String(jornada.id) && !p.pospuesto && p.resultado);
        const pronosticos = (quinielasTemporada || []).filter(q => String(q.jornada_id) === String(jornada.id));
        const aciertosPorUsuario = new Map();

        pronosticos.forEach(q => {
          if (!nombrePorId[q.usuario_id]) return;
          const partido = partidos.find(p => String(p.id) === String(q.partido_id));
          if (partido && q.pronostico === partido.resultado) {
            aciertosPorUsuario.set(q.usuario_id, (aciertosPorUsuario.get(q.usuario_id) || 0) + 1);
          }
        });

        const mayorAcierto = Math.max(0, ...aciertosPorUsuario.values());
        const ganadores = mayorAcierto > 0
          ? [...aciertosPorUsuario.entries()].filter(([, aciertos]) => aciertos === mayorAcierto).map(([id]) => nombrePorId[id])
          : [];
        return { ...jornada, mayorAcierto, ganadores, partidosConResultado: partidos.length };
      });

      contenedor = document.createElement("div");
      contenedor.style.cssText = "position:fixed;left:-10000px;top:0;width:1100px;padding:42px;background:#fff;color:#111827;font-family:Arial,sans-serif;z-index:-1;";
      const tarjetas = resumen.map((j, index) => {
        const ganadorTexto = j.ganadores.length ? j.ganadores.map(escaparHTML).join(", ") : (j.partidosConResultado === 0 ? "Sin resultados capturados" : "Sin aciertos registrados");
        return `<div style="box-sizing:border-box;border:1px solid #d1d5db;border-radius:12px;padding:18px;margin:8px;width:calc(33.333% - 16px);min-height:145px;background:${j.ganadores.length ? "#f0fdf4" : "#f9fafb"};">
          <div style="font-size:15px;font-weight:700;color:#374151;">${escaparHTML(j.nombre || `Jornada ${index + 1}`)}</div>
          <div style="font-size:28px;font-weight:800;color:${j.ganadores.length ? "#15803d" : "#6b7280"};margin:12px 0 8px;">${j.mayorAcierto} aciertos</div>
          <div style="font-size:15px;line-height:1.4;">${ganadorTexto}</div>
        </div>`;
      }).join("");

      contenedor.innerHTML = `
        <div style="text-align:center;border-bottom:3px solid #16a34a;padding-bottom:20px;margin-bottom:24px;">
          <div style="font-size:34px;font-weight:800;">🏆 Ganadores por Jornada</div>
          <div style="font-size:22px;color:#4b5563;margin-top:8px;">${escaparHTML(temporada?.nombre || "Temporada")}</div>
          <div style="font-size:13px;color:#6b7280;margin-top:6px;">Resultados de Quiniela · Temporada completa</div>
        </div>
        <div style="display:flex;flex-wrap:wrap;margin:-8px;">${tarjetas}</div>
        <div style="margin-top:24px;text-align:center;color:#6b7280;font-size:12px;">Reporte generado el ${new Date().toLocaleDateString("es-MX")}</div>`;

      document.body.appendChild(contenedor);
      await new Promise(resolve => setTimeout(resolve, 120));
      const canvas = await html2canvas(contenedor, { scale: 2, backgroundColor: "#ffffff", logging: false, useCORS: true });
      const enlace = document.createElement("a");
      enlace.download = `Ganadores_por_Jornada_${String(temporada?.nombre || "Temporada").replace(/[^a-z0-9_-]/gi, "_")}.jpg`;
      enlace.href = canvas.toDataURL("image/jpeg", 0.95);
      enlace.click();
      setModalReporteXJornada(false);
    } catch (error) {
      console.error("Error al generar reporte X Jornada:", error);
      alert("No se pudo generar el JPG: " + (error.message || "Error desconocido"));
    } finally {
      if (contenedor?.parentNode) contenedor.parentNode.removeChild(contenedor);
      setExportandoXJornada(false);
    }
  };

  //---------------------------------------
  // INTERFAZ
  //---------------------------------------
  if (cargando) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-16 w-16 border-4 border-green-600 border-t-transparent mb-4"></div>
          <p className="text-xl font-semibold text-gray-700">Cargando Dashboard...</p>
          <p className="text-sm text-gray-500 mt-2">Procesando datos de quinielas y survivor</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">Dashboard Administrador</h1>

      <div className="flex flex-wrap gap-3 mb-6">
        <select
          value={jornadaSeleccionada}
          onChange={(e) => setJornadaSeleccionada(Number(e.target.value))}
          className="border rounded px-3 py-2 bg-white"
        >
          {jornadas.map((j) => (
            <option key={j.id} value={j.id}>{j.nombre} {j.activa ? " (Activa)" : ""}</option>
          ))}
        </select>

        <button 
          onClick={exportarImagen} 
          className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 transition"
        >
          📸 Exportar Ranking General Quinielas (JPEG)
        </button>

        <button 
          onClick={abrirModalPDF} 
          className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700 transition"
        >
          📄 Exportar PDF
        </button>
        
        <Link to="/admin" className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 transition">Crear Jornada</Link>
        <Link to="/partidos" className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 transition">Crear Partidos</Link>
        <Link to="/admin/resultados" className="bg-orange-600 text-white px-4 py-2 rounded hover:bg-orange-700 transition">Capturar Resultados</Link>
        <Link to="/posiciones" className="bg-purple-600 text-white px-4 py-2 rounded hover:bg-purple-700 transition">Ranking</Link>
        <Link to="/admin-survivor" className="bg-pink-600 text-white px-4 py-2 rounded hover:bg-pink-700 transition">🏆 Admin Survivor</Link>
        <Link to="/acceso-pronosticos" className="bg-cyan-600 text-white px-4 py-2 rounded hover:bg-cyan-700 transition">🔒 Pronósticos Privados</Link>
        <button onClick={cerrarSesion} className="bg-gray-700 text-white px-4 py-2 rounded hover:bg-gray-800 transition">🚪 Cerrar Sesión</button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="bg-white rounded shadow p-4 border-l-4 border-blue-500">
          <p className="text-gray-500 text-sm font-semibold">JORNADA ACTIVA</p>
          <p className="text-2xl font-bold text-gray-800">{jornadaActiva ? jornadaActiva.nombre : "Sin jornada activa"}</p>
        </div>
        <div className="bg-white rounded shadow p-4 border-l-4 border-green-500">
          <p className="text-gray-500 text-sm font-semibold">TOTAL PARTICIPANTES</p>
          <p className="text-2xl font-bold text-gray-800">{participantes}</p>
        </div>
        <div className="bg-white rounded shadow p-4 border-l-4 border-purple-500">
          <p className="text-gray-500 text-sm font-semibold">QUINIELAS RECIBIDAS (ACTIVA)</p>
          <p className="text-2xl font-bold text-gray-800">{quinielasActivas}</p>
        </div>
      </div>

      <div className="bg-white rounded shadow p-6 mb-8">
        <h2 className="text-xl font-bold mb-4">Participación por Jornada</h2>
        <div style={{ width: '100%', height: 300 }}>
          <ResponsiveContainer>
            <BarChart data={datosGrafica}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="nombre" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="quinielas" name="Quinielas" fill="#16a34a" radius={[4, 4, 0, 0]} />
              <Bar dataKey="survivor" name="Survivor" fill="#db2777" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="mb-8 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setModalReportePersonalizado(true)}
          className="bg-indigo-600 text-white px-5 py-3 rounded-lg font-semibold hover:bg-indigo-700 transition"
        >
          📊 Personalizado
        </button>
        <button
          type="button"
          onClick={abrirModalReporteXJornada}
          className="bg-emerald-700 text-white px-5 py-3 rounded-lg font-semibold hover:bg-emerald-800 transition"
        >
          🏆 X Jornada
        </button>
      </div>

      {modalReporteXJornada && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-xl font-bold text-gray-800">🏆 Reporte X Jornada</h2>
              <button type="button" onClick={() => setModalReporteXJornada(false)} className="text-gray-500 hover:text-gray-800 text-2xl">×</button>
            </div>
            <p className="text-sm text-gray-600 mb-3">Selecciona la temporada. Se incluirán todas sus jornadas, desde la fase regular hasta las finales.</p>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Temporada</label>
            <select
              value={temporadaReporteId}
              onChange={e => setTemporadaReporteId(e.target.value)}
              className="w-full border rounded-lg px-3 py-3 bg-white mb-6"
            >
              {temporadas.map(temporada => (
                <option key={temporada.id} value={temporada.id}>{temporada.nombre}{temporada.activa ? " (Activa)" : ""}</option>
              ))}
            </select>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setModalReporteXJornada(false)} className="px-4 py-2 rounded border hover:bg-gray-50">Cancelar</button>
              <button type="button" onClick={exportarReporteXJornadaJPG} disabled={!temporadaReporteId || exportandoXJornada} className="bg-emerald-700 text-white px-4 py-2 rounded font-semibold hover:bg-emerald-800 disabled:opacity-50">
                {exportandoXJornada ? "Generando JPG..." : "Generar JPG"}
              </button>
            </div>
          </div>
        </div>
      )}

      {modalReportePersonalizado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-xl font-bold text-gray-800">Reporte personalizado</h2>
              <button type="button" onClick={() => setModalReportePersonalizado(false)} className="text-gray-500 hover:text-gray-800 text-2xl">×</button>
            </div>
            <p className="text-sm text-gray-600 mb-4">Selecciona las jornadas que quieres incluir en el reporte.</p>
            <div className="flex flex-wrap gap-2 mb-4">
              <button type="button" onClick={seleccionarTodasJornadasReporte} className="bg-gray-200 px-3 py-2 rounded text-sm hover:bg-gray-300">Todas</button>
              <button type="button" onClick={limpiarJornadasReporte} className="bg-gray-200 px-3 py-2 rounded text-sm hover:bg-gray-300">Ninguna</button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-5">
              {jornadas.map((jornada) => (
                <label key={jornada.id} className="flex items-center gap-3 border rounded-lg p-3 cursor-pointer hover:bg-gray-50">
                  <input type="checkbox" checked={jornadasReporteSeleccionadas.includes(String(jornada.id))} onChange={() => cambiarJornadaReporte(jornada.id)} className="w-5 h-5 accent-indigo-600" />
                  <span className="text-sm font-medium text-gray-700">{jornada.nombre}</span>
                </label>
              ))}
            </div>
            <p className="text-sm text-gray-500 mb-4">{jornadasDelReporte.length} jornada(s) seleccionada(s).</p>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setModalReportePersonalizado(false)} className="px-4 py-2 rounded border hover:bg-gray-50">Cancelar</button>
              <button type="button" onClick={exportarReportePersonalizadoJPG} disabled={jornadasDelReporte.length === 0 || exportandoReporte} className="bg-green-600 text-white px-4 py-2 rounded font-semibold hover:bg-green-700 disabled:opacity-50">
                {exportandoReporte ? "Generando JPG..." : "Descargar en JPG"}
              </button>
            </div>
          </div>
        </div>
      )}

      {jornadaActiva && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                <span className="bg-red-100 text-red-800 text-xs px-2 py-1 rounded-full font-bold">{ausentesQuiniela.length}</span>
                ❌ Faltan Quiniela
              </h2>
            </div>
            {ausentesQuiniela.length > 0 ? (
              <div className="max-h-64 overflow-y-auto pr-2">
                <ul className="space-y-2">
                  {ausentesQuiniela.map((p) => (
                    <li key={p.id} className="flex items-center justify-between p-2 border rounded text-sm bg-gray-50">
                      <div className="flex items-center gap-2">
                        <span className="text-red-600 font-bold">•</span>
                        <span className="text-gray-800 font-medium">{getNombreUsuario(p)}</span>
                      </div>
                      <span className={`text-xs px-2 py-1 rounded-full font-semibold ${
                        p.tipo === 'inactivo' ? 'bg-gray-200 text-gray-700' : 'bg-yellow-100 text-yellow-800'
                      }`}>
                        {p.motivo}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="text-center py-8 text-green-600 bg-green-50 rounded border border-green-200">
                <p className="font-semibold">✅ ¡Todos han registrado su quiniela!</p>
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-lg shadow border border-gray-200">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                <span className="bg-orange-100 text-orange-800 text-xs px-2 py-1 rounded-full font-bold">{ausentesSurvivor.length}</span>
                🦖 Faltan Survivor
              </h2>
            </div>
            {ausentesSurvivor.length > 0 ? (
              <div className="max-h-64 overflow-y-auto pr-2">
                <ul className="space-y-2">
                  {ausentesSurvivor.map((p) => (
                    <li key={p.id} className="flex items-center justify-between p-2 border rounded text-sm bg-gray-50">
                      <div className="flex items-center gap-2">
                        <span className="text-orange-600 font-bold">•</span>
                        <span className="text-gray-800 font-medium">{getNombreUsuario(p)}</span>
                      </div>
                      <span className={`text-xs px-2 py-1 rounded-full font-semibold ${
                        p.tipo === 'eliminado' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-800'
                      }`}>
                        {p.motivo}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="text-center py-8 text-green-600 bg-green-50 rounded border border-green-200">
                <p className="font-semibold">✅ ¡Todos los no eliminados han registrado su survivor!</p>
              </div>
            )}
          </div>
        </div>
      )}

      {modalPDFAbierto && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
          onClick={() => !exportandoPDF && setModalPDFAbierto(false)}
        >
          <div 
            className="bg-white rounded-lg shadow-2xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-gray-800">📄 Exportar PDF</h3>
              <button
                onClick={() => setModalPDFAbierto(false)}
                disabled={exportandoPDF}
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none disabled:opacity-50"
              >
                ×
              </button>
            </div>

            <p className="text-gray-600 mb-4 text-sm">
              Selecciona la jornada que deseas exportar como PDF:
            </p>

            <select
              value={jornadaParaPDF}
              onChange={(e) => setJornadaParaPDF(Number(e.target.value))}
              disabled={exportandoPDF}
              className="w-full border border-gray-300 rounded-md px-3 py-2 mb-6 focus:ring-2 focus:ring-red-500 focus:border-red-500 disabled:bg-gray-100"
            >
              {jornadas.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.nombre} {j.activa ? "(Activa)" : ""}
                </option>
              ))}
            </select>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setModalPDFAbierto(false)}
                disabled={exportandoPDF}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={() => exportarPDF(jornadaParaPDF)}
                disabled={exportandoPDF || !jornadaParaPDF}
                className="px-4 py-2 text-sm font-bold text-white bg-red-600 rounded-md hover:bg-red-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {exportandoPDF ? (
                  <>
                    <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"></div>
                    Generando...
                  </>
                ) : (
                  <>📄 Generar PDF</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
