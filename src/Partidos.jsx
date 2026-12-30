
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
  const [cargandoEquipos, setCargandoEquipos] = useState(false);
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
  }, []);

  useEffect(() => {
    if (temporadaId) {
      cargarJornadasTemporada(temporadaId);
    } else {
      setJornadas([]);
      setJornadaId("");
      setEquiposDisponibles([]);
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

      // Seleccionar automáticamente la temporada activa.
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
  // CARGAR JORNADAS Y EQUIPOS DE LA TEMPORADA
  // =====================================================

  const cargarJornadasTemporada = async (id) => {
    setCargandoJornadas(true);
    setCargandoEquipos(true);

    setJornadas([]);
    setJornadaId("");
    setEquiposDisponibles([]);

    setPartidos(
      Array.from({ length: 9 }, () => ({
        local: "",
        visitante: "",
      }))
    );

    try {
      // Obtener jornadas exclusivamente de la temporada seleccionada.
      const { data: jornadasData, error: errorJornadas } =
        await supabase
          .from("jornadas")
          .select("*")
          .eq("temporada_id", Number(id))
          .order("id", { ascending: true });

      if (errorJornadas) throw errorJornadas;

      const listaJornadas = jornadasData || [];

      setJornadas(listaJornadas);

      // Obtener equipos de todos los partidos de esta temporada.
      if (listaJornadas.length > 0) {
        const idsJornadas = listaJornadas.map(
          (jornada) => jornada.id
        );

        const { data: partidosData, error: errorPartidos } =
          await supabase
            .from("partidos")
            .select("local, visitante")
            .in("jornada_id", idsJornadas);

        if (errorPartidos) throw errorPartidos;

        const nombresEquipos = new Set();

        (partidosData || []).forEach((partido) => {
          if (partido.local) {
            nombresEquipos.add(partido.local.trim());
          }

          if (partido.visitante) {
            nombresEquipos.add(partido.visitante.trim());
          }
        });

        const listaEquipos = Array.from(nombresEquipos).sort(
          (a, b) => a.localeCompare(b)
        );

        setEquiposDisponibles(listaEquipos);
      }

    } catch (error) {
      console.error(
        "Error al cargar jornadas y equipos:",
        error
      );

      alert(
        "No fue posible cargar la información de la temporada: " +
        error.message
      );

    } finally {
      setCargandoJornadas(false);
      setCargandoEquipos(false);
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

    // Verificar que la jornada pertenezca a la temporada.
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

    // Preparar registros completos.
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
      alert(
        "Debes seleccionar local y visitante en al menos un partido."
      );
      return;
    }

    // Evitar que un equipo juegue contra sí mismo.
    const partidoInvalido = registros.find(
      (partido) => partido.local === partido.visitante
    );

    if (partidoInvalido) {
      alert(
        "Un equipo no puede jugar contra sí mismo. Revisa los partidos capturados."
      );
      return;
    }

    setGuardando(true);

    try {
      const { error } = await supabase
        .from("partidos")
        .insert(registros);

      if (error) throw error;

      alert(
        `¡Éxito! Se guardaron ${registros.length} partidos correctamente en ${jornadaSeleccionada.nombre}.`
      );

      // Limpiar formulario.
      setPartidos(
        Array.from({ length: 9 }, () => ({
          local: "",
          visitante: "",
        }))
      );

      // Actualizar catálogo de equipos de la temporada.
      await cargarJornadasTemporada(temporadaId);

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

      {/* SELECCIÓN DE LIGA, TEMPORADA Y JORNADA */}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">

        {/* LIGA */}

        <div>
          <label
            className="block text-sm font-semibold mb-2"
            style={{ color: "#374151" }}
          >
            1. Liga:
          </label>

          <select
            className="w-full p-2 border rounded"
            style={{
              backgroundColor: "#ffffff",
              borderColor: "#d1d5db",
              color: "#111827",
            }}
            value={ligaSeleccionada}
            onChange={(e) =>
              setLigaSeleccionada(e.target.value)
            }
          >
            <option value="Liga MX">
              🇲🇽 Liga MX
            </option>
          </select>
        </div>

        {/* TEMPORADA */}

        <div>
          <label
            className="block text-sm font-semibold mb-2"
            style={{ color: "#374151" }}
          >
            2. Temporada:
          </label>

          <select
            className="w-full p-2 border rounded"
            style={{
              backgroundColor: "#ffffff",
              borderColor: "#d1d5db",
              color: "#111827",
            }}
            value={temporadaId}
            onChange={(e) =>
              cambiarTemporada(e.target.value)
            }
            disabled={
              cargandoTemporadas ||
              temporadas.length === 0
            }
          >
            <option value="">
              {cargandoTemporadas
                ? "Cargando temporadas..."
                : "-- Seleccionar Temporada --"}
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

        {/* JORNADA */}

        <div>
          <label
            className="block text-sm font-semibold mb-2"
            style={{ color: "#374151" }}
          >
            3. Jornada:
          </label>

          <select
            className="w-full p-2 border rounded"
            style={{
              backgroundColor: "#ffffff",
              borderColor: "#d1d5db",
              color: "#111827",
            }}
            value={jornadaId}
            onChange={(e) =>
              setJornadaId(e.target.value)
            }
            disabled={
              !temporadaId ||
              cargandoJornadas ||
              jornadas.length === 0
            }
          >
            <option value="">
              {cargandoJornadas
                ? "Cargando jornadas..."
                : jornadas.length === 0
                ? "Sin jornadas disponibles"
                : "-- Seleccionar Jornada --"}
            </option>

            {jornadas.map((jornada) => (
              <option
                key={jornada.id}
                value={jornada.id}
              >
                {jornada.nombre}
              </option>
            ))}
          </select>
        </div>

      </div>

      {/* INFORMACIÓN DE TEMPORADA */}

      {temporadaActual && (
        <div className="p-3 mb-6 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 text-sm">
          <strong>Temporada seleccionada:</strong>{" "}
          {temporadaActual.nombre ||
            `Temporada ${temporadaActual.id}`}

          {temporadaActual.activa && (
            <span className="ml-2 text-xs font-bold text-emerald-700">
              ● ACTIVA
            </span>
          )}

          <p className="mt-1">
            Las jornadas y el catálogo de equipos corresponden exclusivamente a esta temporada.
          </p>
        </div>
      )}

      {/* AVISOS */}

      {cargandoTemporadas && (
        <div className="p-4 mb-6 text-center rounded bg-gray-100 text-gray-600">
          Cargando temporadas...
        </div>
      )}

      {!cargandoTemporadas &&
        temporadas.length === 0 && (
          <div className="p-4 mb-6 text-center rounded bg-red-50 border border-red-200 text-red-700">
            No existen temporadas registradas.
          </div>
        )}

      {cargandoJornadas && (
        <div className="p-4 mb-6 text-center rounded bg-gray-100 text-gray-600">
          Cargando jornadas de la temporada...
        </div>
      )}

      {!cargandoJornadas &&
        temporadaId &&
        jornadas.length === 0 && (
          <div className="p-4 mb-6 text-center rounded bg-amber-50 border border-amber-200 text-amber-800">
            Esta temporada todavía no tiene jornadas registradas.
          </div>
        )}

      {cargandoEquipos ? (
        <div className="p-4 mb-6 text-center rounded bg-gray-100 text-gray-600">
          Cargando catálogo de equipos de la temporada...
        </div>
      ) : temporadaId &&
        jornadas.length > 0 &&
        equiposDisponibles.length === 0 ? (
        <div className="p-4 mb-6 text-center rounded bg-red-50 border border-red-200 text-red-700">
          No se encontraron equipos registrados en esta temporada.
        </div>
      ) : null}

      {/* FORMULARIO DE PARTIDOS */}

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        {partidos.map((partido, index) => (
          <div
            key={index}
            className="grid grid-cols-2 gap-3 p-3 rounded"
            style={{
              backgroundColor: "#f9fafb",
              border: "1px solid #e5e7eb",
            }}
          >
            {/* LOCAL */}

            <div>
              <span
                className="text-xs font-semibold block mb-1"
                style={{ color: "#6b7280" }}
              >
                Partido {index + 1} - Local
              </span>

              <select
                className="w-full p-2 border rounded"
                style={{
                  backgroundColor: "#ffffff",
                  borderColor: "#d1d5db",
                  color: "#111827",
                }}
                value={partido.local}
                onChange={(e) =>
                  actualizarPartido(
                    index,
                    "local",
                    e.target.value
                  )
                }
                disabled={
                  equiposDisponibles.length === 0 ||
                  cargandoEquipos
                }
              >
                <option value="">
                  -- Seleccionar Local --
                </option>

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

            {/* VISITANTE */}

            <div>
              <span
                className="text-xs font-semibold block mb-1"
                style={{ color: "#6b7280" }}
              >
                Partido {index + 1} - Visitante
              </span>

              <select
                className="w-full p-2 border rounded"
                style={{
                  backgroundColor: "#ffffff",
                  borderColor: "#d1d5db",
                  color: "#111827",
                }}
                value={partido.visitante}
                onChange={(e) =>
                  actualizarPartido(
                    index,
                    "visitante",
                    e.target.value
                  )
                }
                disabled={
                  equiposDisponibles.length === 0 ||
                  cargandoEquipos
                }
              >
                <option value="">
                  -- Seleccionar Visitante --
                </option>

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

      {/* BOTÓN GUARDAR */}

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
        className="w-full mt-6 py-3 px-6 rounded text-white font-semibold transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ backgroundColor: "#2563eb" }}
      >
        {guardando
          ? "Guardando partidos..."
          : "💾 Guardar Partidos Capturados"}
      </button>
    </div>
  );
}
