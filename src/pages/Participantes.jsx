
import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";

export default function Participantes() {
  const [participantes, setParticipantes] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [seleccionados, setSeleccionados] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [totalEnBD, setTotalEnBD] = useState(null);

  useEffect(() => {
    cargarParticipantes();
  }, []);

  const cargarParticipantes = async () => {
    setCargando(true);

    const { data, error, count } = await supabase
      .from("profiles")
      .select(
        "id, nombre_usuario, nombre_completo, email, telefono, banco, clabe, rol, solo_survivor, activo",
        { count: "exact" }
      )
      .order("nombre_usuario", { ascending: true });

    if (error) {
      console.error(error);
      alert("Error al cargar participantes: " + error.message);
      setCargando(false);
      return;
    }

    setTotalEnBD(count);

    setParticipantes(
      (data || []).map((p) => ({
        ...p,
        solo_survivor: p.solo_survivor === true,
        activo: p.activo !== false,
        modificado: false,
      }))
    );

    setSeleccionados([]);
    setCargando(false);
  };

  const toggleSeleccion = (id) => {
    setSeleccionados((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id]
    );
  };

  const toggleSoloSurvivor = (userId) => {
    setParticipantes((prev) =>
      prev.map((p) =>
        p.id === userId
          ? {
              ...p,
              solo_survivor: !p.solo_survivor,
              modificado: true,
            }
          : p
      )
    );
  };

  const guardarModosDeJuego = async () => {
    const usuariosAModificar = participantes.filter(
      (p) => p.modificado && p.activo
    );

    if (usuariosAModificar.length === 0) {
      alert("No hay cambios pendientes en participantes activos.");
      return;
    }

    if (
      !window.confirm(
        `¿Guardar cambios para ${usuariosAModificar.length} usuario(s)?`
      )
    ) return;

    setCargando(true);

    let exitos = 0;
    let fallos = 0;
    let ultimoError = "";

    for (const usuario of usuariosAModificar) {
      const { data, error } = await supabase
        .from("profiles")
        .update({ solo_survivor: usuario.solo_survivor })
        .eq("id", usuario.id)
        .select("id");

      if (error || !data || data.length === 0) {
        fallos++;
        ultimoError = error?.message || "Permisos insuficientes";
      } else {
        exitos++;
      }
    }

    setCargando(false);

    if (fallos === 0) {
      alert(`${exitos} cambio(s) guardado(s).`);
      await cargarParticipantes();
    } else {
      alert(`${exitos} éxitos, ${fallos} fallos.\n${ultimoError}`);
      await cargarParticipantes();
    }
  };

  // Desactivación lógica mediante Edge Function protegida.
  const desactivarUsuarios = async () => {
    if (seleccionados.length === 0) {
      alert("Selecciona al menos un participante.");
      return;
    }

    const confirmacion = window.confirm(
      `¿Desactivar ${seleccionados.length} participante(s)?\n\n` +
      "Se conservarán sus perfiles, quinielas, Survivor, puntajes e historial."
    );

    if (!confirmacion) return;

    setCargando(true);

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        throw new Error("No se encontró una sesión válida.");
      }

      let exitos = 0;
      const fallos = [];

      for (const userId of seleccionados) {
        const response = await fetch(
          "https://cfybuywzclttwbhafjlq.supabase.co/functions/v1/clever-action",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({ userId }),
          }
        );

        const resultado = await response.json();

        if (!response.ok || !resultado.success) {
          fallos.push(resultado.error || "Error desconocido");
        } else {
          exitos++;
        }
      }

      alert(
        `Participantes desactivados: ${exitos}\n` +
        `Operaciones fallidas: ${fallos.length}` +
        (fallos.length ? `\n\nErrores:\n${fallos.join("\n")}` : "")
      );

      await cargarParticipantes();

    } catch (error) {
      console.error(error);
      alert(error.message || "No fue posible desactivar los participantes.");
    } finally {
      setCargando(false);
    }
  };

  // Reactivación: requiere permisos administrativos en Supabase.
  const reactivarUsuario = async (userId, nombre) => {
    if (
      !window.confirm(
        `¿Reactivar la cuenta de ${nombre}?`
      )
    ) return;

    setCargando(true);

    const { data, error } = await supabase
      .from("profiles")
      .update({ activo: true })
      .eq("id", userId)
      .select("id");

    setCargando(false);

    if (error || !data || data.length === 0) {
      alert(
        error?.message ||
        "No se pudo reactivar. Verifica los permisos administrativos."
      );
      return;
    }

    alert("Cuenta reactivada correctamente.");
    await cargarParticipantes();
  };

  const participantesFiltrados = participantes.filter((p) => {
    const texto = busqueda.toLowerCase();

    return (
      (p.nombre_usuario || "").toLowerCase().includes(texto) ||
      (p.nombre_completo || "").toLowerCase().includes(texto) ||
      (p.email || "").toLowerCase().includes(texto)
    );
  });

  const hayCambiosPendientes = participantes.some(
    (p) => p.modificado
  );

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
          <p className="text-2xl font-bold">{totalEnBD ?? "—"}</p>
        </div>

        <div className="bg-green-50 border rounded-xl p-4">
          <p className="text-sm text-gray-600">Activos</p>
          <p className="text-2xl font-bold text-green-700">{activos}</p>
        </div>

        <div className="bg-red-50 border rounded-xl p-4">
          <p className="text-sm text-gray-600">Desactivados</p>
          <p className="text-2xl font-bold text-red-700">{inactivos}</p>
        </div>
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
          Mostrando: <strong>{participantesFiltrados.length}</strong>

          {hayCambiosPendientes && (
            <span className="ml-3 text-sm text-blue-600 font-semibold">
              Hay cambios sin guardar
            </span>
          )}
        </div>

        <div className="flex gap-2 flex-wrap">
          <button
            onClick={cargarParticipantes}
            disabled={cargando}
            className="px-4 py-2 rounded bg-gray-500 text-white"
          >
            🔄 Recargar
          </button>

          <button
            onClick={guardarModosDeJuego}
            disabled={cargando || !hayCambiosPendientes}
            className="px-4 py-2 rounded bg-blue-600 text-white disabled:bg-gray-400"
          >
            💾 Guardar modos
          </button>

          <button
            onClick={desactivarUsuarios}
            disabled={cargando || seleccionados.length === 0}
            className="px-4 py-2 rounded bg-red-600 text-white disabled:bg-gray-400"
          >
            {cargando ? "Procesando..." : "⛔ Desactivar seleccionados"}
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
                  !p.activo ? "bg-red-50" :
                  p.modificado ? "bg-blue-50" : ""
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
                      ● Desactivado
                    </span>
                  )}
                </td>

                <td className="p-3 text-center">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={p.solo_survivor}
                      disabled={!p.activo || cargando}
                      onChange={() => toggleSoloSurvivor(p.id)}
                    />
                    {p.solo_survivor ? "Sí 🦖" : "No"}
                  </label>
                </td>

                <td className="p-3">{p.nombre_usuario || "-"}</td>
                <td className="p-3">{p.nombre_completo || "-"}</td>
                <td className="p-3">{p.email || "-"}</td>
                <td className="p-3">{p.telefono || "-"}</td>
                <td className="p-3">{p.banco || "-"}</td>
                <td className="p-3">{p.clabe || "-"}</td>

                <td className="p-3 text-center">
                  <span className={p.rol === "admin" ? "text-red-600 font-bold" : "text-blue-600"}>
                    {p.rol}
                  </span>
                </td>

                <td className="p-3 text-center">
                  {!p.activo && p.rol !== "admin" && (
                    <button
                      onClick={() =>
                        reactivarUsuario(
                          p.id,
                          p.nombre_usuario || p.email
                        )
                      }
                      disabled={cargando}
                      className="px-3 py-1 rounded bg-green-600 text-white text-sm"
                    >
                      Reactivar
                    </button>
                  )}
                </td>
              </tr>
            ))}

            {participantesFiltrados.length === 0 && (
              <tr>
                <td colSpan="11" className="p-6 text-center text-gray-500">
                  No se encontraron participantes.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
