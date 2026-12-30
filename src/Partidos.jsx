
import { useEffect, useState } from "react";
import { supabase } from "./services/supabase";

export default function Partidos() {
  const [temporadas, setTemporadas] = useState([]);
  const [temporadaId, setTemporadaId] = useState("");

  const [jornadas, setJornadas] = useState([]);
  const [jornadaId, setJornadaId] = useState("");

  const [ligaSeleccionada, setLigaSeleccionada] = useState("Liga MX");

  const [equiposDisponibles, setEquiposDisponibles] = useState([]);

  const [cargandoTemporadas, setCargandoTemporadas] = useState(true);
  const [cargandoJornadas, setCargandoJornadas] = useState(false);
  const [cargandoEquipos, setCargandoEquipos] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const [partidos, setPartidos] = useState(
    Array.from({ length: 9 }, () => ({
      local: "",
      visitante: "",
    }))
  );

  // =====================================================
  // CARGA INICIAL
  // =====================================================

  useEffect(() => {
    cargarTemporadas();
    cargarEquiposHistoricos();
  }, []);

  useEffect(() => {
    if (temporadaId) {
      cargarJornadasTemporada(temporadaId);
    } else {
      setJornadas([]);
      setJornadaId("");
    }
  }, [temporadaId]);

  // =====================================================
  // CARGAR TEMPORADAS
  // =====================================================

  const cargarTemporadas = async () => {
    setCargandoTemporadas(true);

    try {
      const { data, error } = await supabase
        .from("temporadas")
        .select("id, nombre, activa")
        .order("id", { ascending: false });

      if (error) throw error;

      const lista = data || [];

      setTemporadas(lista);

      const temporadaActiva = lista.find(
        (temporada) => temporada.activa === true
      );

      if (temporadaActiva) {
        setTemporadaId(String(temporadaActiva.id));
      } else if (lista.length > 0) {
        setTemporadaId(String(lista[0].id));
      }
    } catch (error) {
      console.error("Error al cargar temporadas:", error);
      alert("No fue posible cargar las temporadas.");
    } finally {
      setCargandoTemporadas(false);
    }
  };

  // =====================================================
  // CARGAR EQUIPOS DESDE EL HISTÓRICO
  // =====================================================

  const cargarEquiposHistoricos = async () => {
    setCargandoEquipos(true);

    try {
      const { data, error } = await supabase
        .from("partidos_historicos")
        .select("local, visita");

      if (error) throw error;

      const nombresEquipos = new Set();

      (data || []).forEach((partido) => {
        if (partido.local && partido.local.trim()) {
          nombresEquipos.add(partido.local.trim());
        }

        if (partido.visita && partido.visita.trim()) {
          nombresEquipos.add(partido.visita.trim());
        }
      });

      const listaEquipos = Array.from(nombresEquipos).sort(
        (a, b) => a.localeCompare(b, "es")
      );

      setEquiposDisponibles(listaEquipos);

      console.log(
        "Equipos cargados desde partidos_historicos:",
        listaEquipos.length
      );
    } catch (error) {
      console.error("Error al cargar equipos históricos:", error);

      alert(
        "No fue posible cargar los equipos del histórico: " +
          error.message
      );
    } finally {
      setCargandoEquipos(false);
    }
  };

  // =====================================================
  // CARGAR JORNADAS DE LA TEMPORADA
  // =====================================================

  const cargarJornadasTemporada = async (id) => {
    setCargandoJornadas(true);
    setJornadas([]);
    setJornadaId("");

    setPartidos(
      Array.from({ length: 9 }, () => ({
        local: "",
        visitante: "",
      }))
    );

    try {
      const { data, error } = await supabase
        .from("jornadas")
        .select("*")
        .eq("temporada_id", Number(id))
        .order("id", { ascending: true });

      if (error) throw error;

      setJornadas(data || []);
    } catch (error) {
      console.error("Error al cargar jornadas:", error);

      alert(
        "No fue posible cargar las jornadas: " + error.message
      );
    } finally {
      setCargandoJornadas(false);
    }
  };

  // =====================================================
  // CAMBIAR TEMPORADA
  // =====================================================

  const cambiarTemporada = (id) => {
    setTemporadaId(id);
  };

  // =====================================================
  // ACTUALIZAR PARTIDO
  // =====================================================

  const actualizarPartido = (index, campo, valor) => {
    setPartidos((actuales) =>
      actuales.map((partido, i) =>
        i === index
          ? { ...partido, [campo]: valor }
          : partido
      )
    );
  };

  // =====================================================
  // GUARDAR PARTIDOS
  // =====================================================

  const guardarPartidos = async () => {
    if (!ligaSeleccionada) {
      alert("Selecciona una liga.");
      return;
    }

    if (!temporadaId) {
      alert("Selecciona una temporada.");
      return;
    }

    if (!jornadaId) {
      alert("Selecciona una jornada.");
      return;
    }

    const jornadaSeleccionada = jornadas.find(
      (jornada) => String(jornada.id) === String(jornadaId)
    );

    if (
      !jornadaSeleccionada ||
      String(jornadaSeleccionada.temporada_id) !==
        String(temporadaId)
    ) {
      alert(
        "La jornada seleccionada no pertenece a la temporada elegida."
      );
      return;
    }

    const registros = partidos
      .filter(
        (partido) =>
          partido.local.trim() !== "" &&
          partido.visitante.trim() !== ""
      )
      .map((partido) => ({
        jornada_id: Number(jornadaId),
        local: partido.local.trim(),
        visitante: partido.visitante.trim(),
      }));

    if (registros.length === 0) {
      alert("Debes capturar al menos un partido completo.");
      return;
    }

    const partidoInvalido = registros.find(
      (partido) => partido.local === partido.visitante
    );

    if (partidoInvalido) {
      alert("Un equipo no puede jugar contra sí mismo.");
      return;
    }

    // Evitar que un equipo aparezca en dos partidos
    // de la misma jornada.
    const equiposUtilizados = new Set();

    for (const partido of registros) {
      const local = partido.local.toLowerCase();
      const visitante = partido.visitante.toLowerCase();

      if (
        equiposUtilizados.has(local) ||
        equiposUtilizados.has(visitante)
      ) {
        alert(
          "Un equipo aparece en más de un partido. Revisa la jornada."
        );
        return;
      }

      equiposUtilizados.add(local);
      equiposUtilizados.add(visitante);
    }

    setGuardando(true);

    try {
      const { error } = await supabase
        .from("partidos")
        .insert(registros);

      if (error) throw error;

      alert(
        `Se guardaron ${registros.length} partidos correctamente.`
      );

      setPartidos(
        Array.from({ length: 9 }, () => ({
          local: "",
          visitante: "",
        }))
      );
    } catch (error) {
      console.error("Error al guardar partidos:", error);

      alert("Error al guardar: " + error.message);
    } finally {
      setGuardando(false);
    }
  };

  // =====================================================
  // DATOS DE PRESENTACIÓN
  // =====================================================

  const temporadaActual = temporadas.find(
    (temporada) =>
      String(temporada.id) === String(temporadaId)
  );

  // =====================================================
  // INTERFAZ
  // =====================================================

  return (
    <div
      style={{
        maxWidth: "48rem",
        margin: "0 auto",
        padding: "24px",
        backgroundColor: "#ffffff",
        borderRadius: "8px",
        boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
      }}
    >
      <h1
        className="text-2xl font-bold mb-6"
        style={{ color: "#111827" }}
      >
        ⚽ Carga Masiva de Partidos
      </h1>

      {/* FILTROS */}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">

        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">
            1. Liga:
          </label>

          <select
            className="w-full p-2 border rounded"
            value={ligaSeleccionada}
            onChange={(e) =>
              setLigaSeleccionada(e.target.value)
            }
          >
            <option value="Liga MX">🇲🇽 Liga MX</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">
            2. Temporada:
          </label>

          <select
            className="w-full p-2 border rounded"
            value={temporadaId}
            onChange={(e) =>
              cambiarTemporada(e.target.value)
            }
            disabled={cargandoTemporadas}
          >
            <option value="">
              -- Seleccionar Temporada --
            </option>

            {temporadas.map((temporada) => (
              <option
                key={temporada.id}
                value={temporada.id}
              >
                {temporada.nombre ||
                  `Temporada ${temporada.id}`}
                {temporada.activa ? " (Activa)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-2 text-gray-700">
            3. Jornada:
          </label>

          <select
            className="w-full p-2 border rounded"
            value={jornadaId}
            onChange={(e) => setJornadaId(e.target.value)}
            disabled={
              !temporadaId ||
              cargandoJornadas ||
              jornadas.length === 0
            }
          >
            <option value="">
              {cargandoJornadas
                ? "Cargando jornadas..."
                : "-- Seleccionar Jornada --"}
            </option>

            {jornadas.map((jornada) => (
              <option key={jornada.id} value={jornada.id}>
                {jornada.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* INFORMACIÓN DE TEMPORADA */}

      {temporadaActual && (
        <div className="p-3 mb-6 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 text-sm">
          <strong>Temporada:</strong>{" "}
          {temporadaActual.nombre ||
            `Temporada ${temporadaActual.id}`}

          {temporadaActual.activa && (
            <span className="ml-2 font-bold text-green-700">
              ● ACTIVA
            </span>
          )}

          <p className="mt-1">
            Las jornadas pertenecen a esta temporada. El
            catálogo de equipos se obtiene del histórico general.
          </p>
        </div>
      )}

      {/* ESTADO DEL CATÁLOGO */}

      <div className="mb-5 p-3 rounded border bg-gray-50 text-sm text-gray-700">
        {cargandoEquipos ? (
          "Cargando equipos del histórico..."
        ) : (
          <>
            <strong>Equipos disponibles:</strong>{" "}
            {equiposDisponibles.length}
            {equiposDisponibles.length > 0
              ? " equipos cargados desde partidos históricos."
              : " No se encontraron equipos."}
          </>
        )}
      </div>

      {cargandoJornadas && (
        <p className="mb-4 text-gray-600">
          Cargando jornadas...
        </p>
      )}

      {!cargandoJornadas &&
        temporadaId &&
        jornadas.length === 0 && (
          <div className="p-3 mb-4 rounded bg-yellow-50 text-yellow-800">
            Esta temporada todavía no tiene jornadas.
          </div>
        )}

      {/* PARTIDOS */}

      <div className="flex flex-col gap-3">
        {partidos.map((partido, index) => (
          <div
            key={index}
            className="grid grid-cols-2 gap-3 p-3 rounded border bg-gray-50"
          >
            <div>
              <label className="text-xs font-semibold block mb-1 text-gray-600">
                Partido {index + 1} - Local
              </label>

              <select
                className="w-full p-2 border rounded bg-white"
                value={partido.local}
                onChange={(e) =>
                  actualizarPartido(
                    index,
                    "local",
                    e.target.value
                  )
                }
                disabled={
                  cargandoEquipos ||
                  equiposDisponibles.length === 0
                }
              >
                <option value="">-- Local --</option>

                {equiposDisponibles.map((equipo) => (
                  <option
                    key={`local-${equipo}`}
                    value={equipo}
                    disabled={equipo === partido.visitante}
                  >
                    {equipo}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1 text-gray-600">
                Partido {index + 1} - Visitante
              </label>

              <select
                className="w-full p-2 border rounded bg-white"
                value={partido.visitante}
                onChange={(e) =>
                  actualizarPartido(
                    index,
                    "visitante",
                    e.target.value
                  )
                }
                disabled={
                  cargandoEquipos ||
                  equiposDisponibles.length === 0
                }
              >
                <option value="">-- Visitante --</option>

                {equiposDisponibles.map((equipo) => (
                  <option
                    key={`visitante-${equipo}`}
                    value={equipo}
                    disabled={equipo === partido.local}
                  >
                    {equipo}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </div>

      {/* GUARDAR */}

      <button
        onClick={guardarPartidos}
        disabled={
          guardando ||
          cargandoJornadas ||
          cargandoEquipos ||
          !temporadaId ||
          !jornadaId ||
          equiposDisponibles.length === 0
        }
        className="w-full mt-6 py-3 px-6 rounded text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ backgroundColor: "#2563eb" }}
      >
        {guardando
          ? "Guardando partidos..."
          : "💾 Guardar Partidos Capturados"}
      </button>
    </div>
  );
}
