
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "./services/supabase";

export default function UserRoute({ children }) {
  const navigate = useNavigate();
  const [verificando, setVerificando] = useState(true);

  useEffect(() => {
    let mounted = true;
    let verificandoAcceso = false;

    const verificarAccesoUsuario = async () => {
      if (verificandoAcceso) return;
      verificandoAcceso = true;

      try {
        const {
          data: { user },
          error: errorSesion
        } = await supabase.auth.getUser();

        if (errorSesion || !user) {
          await supabase.auth.signOut();

          if (mounted) navigate("/", { replace: true });
          return;
        }

        const { data: perfil, error } = await supabase
          .from("profiles")
          .select("rol, activo")
          .eq("id", user.id)
          .single();

        const estaActivo = perfil?.activo === true;
        const esUsuario = perfil?.rol?.toLowerCase() === "usuario";

        if (error || !perfil || !estaActivo || !esUsuario) {
          console.warn("Acceso de usuario denegado.");

          await supabase.auth.signOut();

          if (mounted) navigate("/", { replace: true });
          return;
        }

        if (mounted) setVerificando(false);

      } catch (error) {
        console.error("Error verificando usuario:", error);

        await supabase.auth.signOut();

        if (mounted) navigate("/", { replace: true });

      } finally {
        verificandoAcceso = false;
      }
    };

    verificarAccesoUsuario();

    const alRecuperarVentana = () => verificarAccesoUsuario();
    window.addEventListener("focus", alRecuperarVentana);

    const intervalo = setInterval(verificarAccesoUsuario, 30000);

    return () => {
      mounted = false;
      window.removeEventListener("focus", alRecuperarVentana);
      clearInterval(intervalo);
    };
  }, [navigate]);

  if (verificando) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent mb-4"></div>
          <p className="text-gray-700 font-semibold">
            Verificando acceso...
          </p>
        </div>
      </div>
    );
  }

  return children;
}
