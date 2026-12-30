
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "./services/supabase";

export default function AdminRoute({ children }) {
  const navigate = useNavigate();
  const [verificando, setVerificando] = useState(true);

  useEffect(() => {
    let mounted = true;
    let verificandoAcceso = false;

    const verificarAccesoAdmin = async () => {
      if (verificandoAcceso) return;

      verificandoAcceso = true;

      try {
        const {
          data: { user },
          error: errorSesion
        } = await supabase.auth.getUser();

        if (errorSesion || !user) {
          if (mounted) navigate("/", { replace: true });
          return;
        }

        const { data: perfil, error } = await supabase
          .from("profiles")
          .select("rol, activo")
          .eq("id", user.id)
          .maybeSingle();

        const esAdmin =
          !error &&
          perfil?.rol?.toLowerCase() === "admin";

        const estaActivo = perfil?.activo !== false;

        if (!esAdmin || !estaActivo) {
          console.warn(
            "Acceso administrativo denegado: cuenta no autorizada o suspendida."
          );

          await supabase.auth.signOut();

          if (mounted) {
            navigate("/", { replace: true });
          }

          return;
        }

        if (mounted) {
          setVerificando(false);
        }

      } catch (error) {
        console.error("Error verificando acceso:", error);

        await supabase.auth.signOut();

        if (mounted) {
          navigate("/", { replace: true });
        }

      } finally {
        verificandoAcceso = false;
      }
    };

    // Verificar al entrar
    verificarAccesoAdmin();

    // Volver a verificar al regresar a la pestaña
    const verificarAlRegresar = () => {
      if (document.visibilityState === "visible") {
        verificarAccesoAdmin();
      }
    };

    window.addEventListener("focus", verificarAccesoAdmin);
    document.addEventListener(
      "visibilitychange",
      verificarAlRegresar
    );

    // Comprobar periódicamente si el administrador sigue activo
    const intervalo = setInterval(
      verificarAccesoAdmin,
      30000
    );

    return () => {
      mounted = false;
      clearInterval(intervalo);
      window.removeEventListener(
        "focus",
        verificarAccesoAdmin
      );
      document.removeEventListener(
        "visibilitychange",
        verificarAlRegresar
      );
    };
  }, [navigate]);

  if (verificando) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent mb-4"></div>
          <p className="text-gray-700 font-semibold">
            Verificando permisos...
          </p>
        </div>
      </div>
    );
  }

  return children;
}
