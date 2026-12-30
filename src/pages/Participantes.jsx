
import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";

const FUNCTION_URL =
  "https://cfybuywzclttwbhafjlq.supabase.co/functions/v1/clever-action";

export default function Participantes() {
  const [participantes, setParticipantes] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [seleccionados, setSeleccionados] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [totalEnBD, setTotalEnBD] = useState(null);

  const [temporadaActiva, setTemporadaActiva] = useState(null);
  const [errorTemporada, setErrorTemporada] = useState("");
  const [modalidades, setModalidades] = useState({});

  useEffect(() => {
    cargarParticipantes();
  }, []);

  const cargarParticipantes = async () => {
    setCargando(true);

    try {
      // 1. Consultar participantes.
      const { data, error, count } = await supabase
        .from("profiles")
        .select(
          "id, nombre_usuario, nombre_completo, email, telefono, banco, clabe, rol, solo_survivor, activo",
          { count: "exact" }
        )
        .order("nombre_usuario", { ascending: true });

      console.log("PARTICIPANTES RECIBIDOS:", data);
      console.log("ERROR DE CONSULTA:", error);

      if (error) {
        throw new Error(
          "Error al cargar participantes: " + error.message
        );
      }

      setTotalEnBD(count);

      setParticipantes(
        (data || []).map((p) => ({
          ...p,
          activo: p.activo !== false,
        }))
      );

      setSeleccionados([]);

      // 2. Consultar temporada activa.
      const { data: temporadas, error: errorTemporada } =
        await supabase
          .from("temporadas")
          .select("id, nombre")
          .eq("activa", true)
          .limit(2);

      if (errorTemporada) {
        throw new Error(
          "Error al consultar la temporada: " +
            errorTemporada.message
        );
      }

      if (!temporadas || temporadas.length === 0) {
        setTemporadaActiva(null);
        setModalidades({});
        setErrorTemporada("No existe una temporada activa.");
        return;
      }

      if (temporadas.length > 1) {
        setTemporadaActiva(null);
        setModalidades({});
        setErrorTemporada(
          "Hay más de una temporada activa. Debe existir solamente una."
        );
        return;
      }

      const temporada = temporadas[0];

      setTemporadaActiva(temporada);
      setErrorTemporada("");

      // 3. Consultar modalidades de esa temporada.
      const { data: asignaciones, error: errorAsignaciones } =
        await supabase
          .from("participacion_temporada")
          .select("usuario_id, modalidad")
          .eq("temporada_id", temporada.id);

      if (errorAsignaciones) {
        throw new Error(
          "Error al consultar las modalidades: " +
            errorAsignaciones.message
        );
      }

      const mapaModalidades = {};

      (asignaciones || []).forEach((asignacion) => {
        mapaModalidades[asignacion.usuario_id] =
          asignacion.modalidad;
      });

      setModalidades(mapaModalidades);

    } catch (error) {
      console.error(error);
      alert(error.message);
    } finally {
      setCargando(false);
    }
  };

  const toggleSeleccion = (id) => {
    setSeleccionados((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id]
    );
  };

  // Operación administrativa centralizada en clever-action.
  const ejecutarAccion = async (userId, action, datosExtra = {}) => {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      throw new Error("No se encontró una sesión válida.");
    }

    const response = await fetch(FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        userId,
        action,
        ...datosExtra,
      }),
    });

    const resultado = await response.json();

    if (!response.ok || !resultado.success) {
      throw new Error(
        resultado.error || "No fue posible completar la operación."
      );
    }

    return resultado;
  };

  // Asignar o cambiar modalidad del participante.
  const cambiarModalidad = async (userId, modalidad) => {
    if (!temporadaActiva) {
      alert("No hay una temporada activa para asignar modalidades.");
      return;
    }

    const modalidadesPermitidas = [
      "ambas",
      "quiniela",
      "survivor",
    ];

    if (!modalidadesPermitidas.includes(modalidad)) {
      alert("La modalidad seleccionada no es válida.");
      return;
    }

    setCargando(true);

    try {
      const resultado = await ejecutarAccion(
        userId,
        "assign_modality",
        { modalidad }
      );

      setModalidades((prev) => ({
        ...prev,
        [userId]: modalidad,
      }));

      alert(
        resultado.message ||
          "Modalidad asignada correctamente."
      );

    } catch (error) {
      console.error(error);
      alert(error.message || "No fue posible asignar la modalidad.");
    } finally {
      setCargando(false);
    }
  };

  const suspenderSeleccionados = async () => {
    if (seleccionados.length === 0) {
      alert("Selecciona al menos un participante.");
      return;
    }

    const confirmacion = window.confirm(
      `¿Suspender ${seleccionados.length} participante(s)?\n\n` +
        "Se conservarán sus perfiles, quinielas, Survivor, puntajes e historial."
    );

    if (!confirmacion) return;

    setCargando(true);

    let exitos = 0;
    const fallos = [];

    try {
      for (const userId of seleccionados) {
        try {
          await ejecutarAccion(userId, "deactivate");
          exitos++;
        } catch (error) {
          fallos.push(error.message);
        }
      }

      alert(
        `Participantes suspendidos: ${exitos}\n` +
          `Operaciones fallidas: ${fallos.length}` +
          (fallos.length
            ? `\n\nErrores:\n${fallos.join("\n")}`
            : "")
      );

      await cargarParticipantes();

    } catch (error) {
      console.error(error);
      alert(error.message);
    } finally {
      setCargando(false);
    }
  };

  const reactivarUsuario = async (userId, nombre) => {
    const confirmacion = window.confirm(
      `¿Reactivar la cuenta de ${nombre}?\n\n` +
        "El participante podrá volver a acceder a la aplicación."
    );

    if (!confirmacion) return;

    setCargando(true);

    try {
      await ejecutarAccion(userId, "reactivate");

      alert("Cuenta reactivada correctamente.");

      await cargarParticipantes();

    } catch (error) {
      console.error(error);
      alert(error.message || "No fue posible reactivar al participante.");
    } finally {
      setCargando(false);
    }
  };

  const participantesFiltrados = participantes.filter((p) => {
    const texto = busqueda.toLowerCase();

    return (
      (p.nombre_usuario || "").toLowerCase().includes(texto) ||
      (p.nombre_completo || "").toLowerCase().includes(texto) ||
      (p.email || "").toLowerCase().includes(texto)
    );
  });

  const activos = participantes.filter((p) => p.activo).length;
  const inactivos = participantes.filter((p) => !p.activo).length;

  return (
    <div className="max-w-7xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">
        👥 Participantes
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        <div className="bg-blue-50 border rounded-xl p-4">
          <p className="text-sm text-gray-600">Total registrados</p>
          <p className="text-2xl font-bold">
            {totalEnBD ?? "—"}
          </p>
        </div>

        <div className="bg-green-50 border rounded-xl p-4">
          <p className="text-sm text-gray-600">Activos</p>
          <p className="text-2xl font-bold text-green-700">
            {activos}
          </p>
        </div>

        <div className="bg-red-50 border rounded-xl p-4">
          <p className="text-sm text-gray-600">Suspendidos</p>
          <p className="text-2xl font-bold text-red-700">
            {inactivos}
          </p>
        </div>
      </div>

      {/* Información de temporada */}
      <div className="mb-4 p-4 border rounded-lg bg-gray-50">
        <p className="font-semibold">
          Temporada de asignación:
        </p>

        {temporadaActiva ? (
          <p className="text-green-700 font-semibold">
            ● {temporadaActiva.nombre}
          </p>
        ) : (
          <p className="text-red-600">
            {errorTemporada || "Consultando temporada..."}
          </p>
        )}
      </div>

      <input
        type="text"
        placeholder="Buscar participante..."
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
        className="border p-3 rounded-lg w-full mb-4"
      />

      <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
        <div>
          Mostrando:{" "}
          <strong>{participantesFiltrados.length}</strong>
        </div>

        <div className="flex gap-2 flex-wrap">
          <button
            onClick={cargarParticipantes}
            disabled={cargando}
            className="px-4 py-2 rounded bg-gray-500 text-white disabled:bg-gray-300"
          >
            🔄 Recargar
          </button>

          <button
            onClick={suspenderSeleccionados}
            disabled={cargando || seleccionados.length === 0}
            className="px-4 py-2 rounded bg-red-600 text-white disabled:bg-gray-400"
          >
            {cargando
              ? "Procesando..."
              : "⛔ Suspender seleccionados"}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto border rounded shadow">
        <table className="w-full">
          <thead className="bg-gray-200">
            <tr>
              <th className="p-3">Seleccionar</th>
              <th className="p-3">Estado</th>
              <th className="p-3">Solo Survivor</th>
              <th className="p-3">Modalidad</th>
              <th className="p-3 text-left">Usuario</th>
              <th className="p-3 text-left">Nombre completo</th>
              <th className="p-3 text-left">Correo</th>
              <th className="p-3 text-left">Teléfono</th>
              <th className="p-3 text-left">Banco</th>
              <th className="p-3 text-left">CLABE</th>
              <th className="p-3">Rol</th>
              <th className="p-3">Acción</th>
            </tr>
          </thead>

          <tbody>
            {participantesFiltrados.map((p) => (
              <tr
                key={p.id}
                className={`border-t hover:bg-gray-50 ${
                  !p.activo ? "bg-red-50" : ""
                }`}
              >
                <td className="p-3 text-center">
                  {p.rol !== "admin" && (
                    <input
                      type="checkbox"
                      checked={seleccionados.includes(p.id)}
                      disabled={!p.activo || cargando}
                      onChange={() => toggleSeleccion(p.id)}
                    />
                  )}
                </td>

                <td className="p-3 text-center">
                  {p.activo ? (
                    <span className="text-green-700 font-semibold">
                      ● Activo
                    </span>
                  ) : (
                    <span className="text-red-700 font-semibold">
                      ● Suspendido
                    </span>
                  )}
                </td>

                <td className="p-3 text-center">
                  {p.solo_survivor ? "Sí 🦖" : "No"}
                  <div className="text-xs text-gray-500">
                    Solo lectura
                  </div>
                </td>

                <td className="p-3 text-center">
                  {p.rol !== "admin" ? (
                    <select
                      value={modalidades[p.id] || ""}
                      onChange={(e) =>
                        cambiarModalidad(p.id, e.target.value)
                      }
                      disabled={
                        cargando ||
                        !temporadaActiva
                      }
                      className="border rounded-lg p-2 min-w-32 bg-white disabled:bg-gray-100"
                    >
                      <option value="" disabled>
                        Pendiente
                      </option>
                      <option value="ambas">Ambas</option>
                      <option value="quiniela">Quiniela</option>
                      <option value="survivor">Survivor</option>
                    </select>
                  ) : (
                    <span className="text-gray-400">No aplica</span>
                  )}
                </td>

                <td className="p-3">
                  {p.nombre_usuario || "-"}
                </td>

                <td className="p-3">
                  {p.nombre_completo || "-"}
                </td>

                <td className="p-3">{p.email || "-"}</td>
                <td className="p-3">{p.telefono || "-"}</td>
                <td className="p-3">{p.banco || "-"}</td>
                <td className="p-3">{p.clabe || "-"}</td>

                <td className="p-3 text-center">
                  <span
                    className={
                      p.rol === "admin"
                        ? "text-red-600 font-bold"
                        : "text-blue-600"
                    }
                  >
                    {p.rol}
                  </span>
                </td>

                <td className="p-3 text-center">
                  {!p.activo && p.rol !== "admin" && (
                    <button
                      onClick={() =>
                        reactivarUsuario(
                          p.id,
                          p.nombre_usuario ||
                            p.email ||
                            "participante"
                        )
                      }
                      disabled={cargando}
                      className="px-3 py-1 rounded bg-green-600 text-white text-sm disabled:bg-gray-400"
                    >
                      Reactivar
                    </button>
                  )}
                </td>
              </tr>
            ))}

            {participantesFiltrados.length === 0 && (
              <tr>
                <td
                  colSpan="12"
                  className="p-6 text-center text-gray-500"
                >
                  No se encontraron participantes.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-sm text-gray-500">
        La suspensión conserva el perfil y todo el historial del participante.
        La eliminación definitiva no está habilitada.
      </p>
    </div>
  );
}
