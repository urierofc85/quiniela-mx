
import { useEffect, useState } from "react";
import { supabase } from "./services/supabase";

export default function Partidos() {
  const [temporadas, setTemporadas] = useState([]);
  const [temporadaId, setTemporadaId] = useState("");

  const [jornadas, setJornadas] = useState([]);
  const [jornadaId, setJornadaId] = useState("");

  const [ligaSeleccionada, setLigaSeleccionada] = useState("Liga MX");

  const [equiposDisponibles, setEquiposDisponibles] = useState([]);
  const [temporadaEquipos, setTemporadaEquipos] = useState(null);

  const [cargandoTemporadas, setCargandoTemporadas] = useState(true);
  const [cargandoJornadas, setCargandoJornadas] = useState(false);
  const [cargandoEquipos, setCargandoEquipos] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const crearPartidosVacios = () =>
    Array.from({ length: 9 }, () => ({
      local: "",
      visitante: "",
    }));

  const [partidos, setPartidos] = useState(crearPartidosVacios);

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

      if (lista.length === 0) {
        setTemporadaId("");
        setEquiposDisponibles([]);
        return;
      }

      const indiceActiva = lista.findIndex(
        (temporada) => temporada.activa === true
      );

      const indiceActual = indiceActiva >= 0 ? indiceActiva : 0;
      const temporadaActual = lista[indiceActual];

      setTemporadaId(String(temporadaActual.id));

      const temporadaAnterior = lista[indiceActual + 1];

      if (!temporadaAnterior) {
        setEquiposDisponibles([]);
        setTemporadaEquipos(null);

        alert(
          "No se encontró una temporada anterior a la temporada activa."
        );

        return;
      }

      setTemporadaEquipos(temporadaAnterior);

      await cargarEquiposDeTemporada(temporadaAnterior.id);

    } catch (error) {
      console.error("Error al cargar temporadas:", error);
      alert("No fue posible cargar las temporadas.");
    } finally {
      setCargandoTemporadas(false);
    }
  };

  // =====================================================
  // CARGAR EQUIPOS DE LA TEMPORADA ANTERIOR
  // =====================================================

  const cargarEquiposDeTemporada = async (id) => {
    setCargandoEquipos(true);
    setEquiposDisponibles([]);

    try {
      const { data: jornadasData, error: errorJornadas } =
        await supabase
          .from("jornadas")
          .select("id")
          .eq("temporada_id", id);

      if (errorJornadas) throw errorJornadas;

      const listaJornadas = jornadasData || [];

      if (listaJornadas.length === 0) {
        throw new Error(
          "La temporada anterior no tiene jornadas registradas."
        );
      }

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
        if (partido.local && partido.local.trim()) {
          nombresEquipos.add(partido.local.trim());
        }

        if (partido.visitante && partido.visitante.trim()) {
          nombresEquipos.add(partido.visitante.trim());
        }
      });

      const listaEquipos = Array.from(nombresEquipos).sort(
        (a, b) => a.localeCompare(b, "es")
      );

      setEquiposDisponibles(listaEquipos);

      console.log("Temporada utilizada para catálogo:", id);
      console.log("Equipos obtenidos:", listaEquipos);

    } catch (error) {
      console.error(
        "Error al cargar equipos de la temporada anterior:",
        error
      );

      setEquiposDisponibles([]);

      alert(
        "No fue posible cargar los equipos de la temporada anterior: " +
          error.message
      );
    } finally {
      setCargandoEquipos(false);
    }
  };

  // =====================================================
  // CARGAR JORNADAS
  // =====================================================

  const cargarJornadasTemporada = async (id) => {
    setCargandoJornadas(true);
    setJornadas([]);
    setJornadaId("");
    setPartidos(crearPartidosVacios());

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
  // EQUIPOS YA UTILIZADOS
  // =====================================================

  const obtenerEquiposUtilizados = (indexActual, campoActual) => {
    const utilizados = new Set();

    partidos.forEach((partido, index) => {
      if (index === indexActual) {
        return;
      }

      if (partido.local) {
        utilizados.add(partido.local.toLowerCase());
      }

      if (partido.visitante) {
        utilizados.add(partido.visitante.toLowerCase());
      }
    });

    return utilizados;
  };

  // =====================================================
  // OPCIONES DISPONIBLES PARA CADA SELECTOR
  // =====================================================

  const obtenerOpcionesEquipos = (index, campo) => {
    const partidoActual = partidos[index];

    const equipoContrario =
      campo === "local"
        ? partidoActual.visitante
        : partidoActual.local;

    const utilizados = obtenerEquiposUtilizados(index, campo);

    return equiposDisponibles.filter((equipo) => {
      const nombre = equipo.toLowerCase();

      if (equipoContrario &&
          nombre === equipoContrario.toLowerCase()) {
        return false;
      }

      if (utilizados.has(nombre)) {
        return false;
      }

      return true;
    });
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

    if (equiposDisponibles.length === 0) {
      alert("No hay equipos disponibles para seleccionar.");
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
      (partido) =>
        partido.local.toLowerCase() ===
        partido.visitante.toLowerCase()
    );

    if (partidoInvalido) {
      alert("Un equipo no puede jugar contra sí mismo.");
      return;
    }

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

      setPartidos(crearPartidosVacios());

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

      {/* INFORMACIÓN DE TEMPORADAS */}

      {temporadaActual && (
        <div className="p-3 mb-4 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 text-sm">
          <strong>Temporada de captura:</strong>{" "}
          {temporadaActual.nombre ||
            `Temporada ${temporadaActual.id}`}

          {temporadaActual.activa && (
            <span className="ml-2 font-bold text-green-700">
              ● ACTIVA
            </span>
          )}
        </div>
      )}

      {temporadaEquipos && (
        <div className="p-3 mb-5 rounded-lg border border-gray-200 bg-gray-50 text-gray-700 text-sm">
          <strong>Catálogo de equipos:</strong>{" "}
          {temporadaEquipos.nombre ||
            `Temporada ${temporadaEquipos.id}`}
          <br />
          <strong>Equipos disponibles:</strong>{" "}
          {cargandoEquipos
            ? "Cargando..."
            : equiposDisponibles.length}
        </div>
      )}

      {/* ESTADO DE CARGA */}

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

      {cargandoEquipos && (
        <p className="mb-4 text-gray-600">
          Cargando equipos de la temporada anterior...
        </p>
      )}

      {!cargandoEquipos &&
        equiposDisponibles.length === 0 && (
          <div className="p-3 mb-4 rounded bg-red-50 text-red-700">
            No se encontraron equipos en la temporada anterior.
          </div>
        )}

      {/* FORMULARIO DE PARTIDOS */}

      <div className="flex flex-col gap-3">
        {partidos.map((partido, index) => {
          const opcionesLocal = obtenerOpcionesEquipos(
            index,
            "local"
          );

          const opcionesVisitante = obtenerOpcionesEquipos(
            index,
            "visitante"
          );

          return (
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

                  {partido.local &&
                    !opcionesLocal.includes(partido.local) && (
                      <option value={partido.local}>
                        {partido.local}
                      </option>
                    )}

                  {opcionesLocal.map((equipo) => (
                    <option
                      key={`local-${equipo}`}
                      value={equipo}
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

                  {partido.visitante &&
                    !opcionesVisitante.includes(partido.visitante) && (
                      <option value={partido.visitante}>
                        {partido.visitante}
                      </option>
                    )}

                  {opcionesVisitante.map((equipo) => (
                    <option
                      key={`visitante-${equipo}`}
                      value={equipo}
                    >
                      {equipo}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          );
        })}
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
