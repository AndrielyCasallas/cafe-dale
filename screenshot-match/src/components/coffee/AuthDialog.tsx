import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useOffline } from "@/offline/provider";
import type { ApiRole } from "@/offline/model";

type AuthMode = "login" | "register";
const publicRoles: { value: ApiRole; label: string }[] = [
  { value: "productor", label: "Productor" },
  { value: "intermediario", label: "Intermediario" },
  { value: "centro_acopio", label: "Centro de acopio" },
  { value: "exportadora", label: "Exportadora" },
  { value: "comprador_exterior", label: "Comprador exterior" },
];

export function AuthDialog({
  open,
  onClose,
  required = false,
}: {
  open: boolean;
  onClose: () => void;
  required?: boolean;
}) {
  const { login, register, regions } = useOffline();
  const [mode, setMode] = useState<AuthMode>("login");
  const [selectedRole, setSelectedRole] = useState<ApiRole>("productor");
  const [regionOptions, setRegionOptions] = useState<{ id: number; nombre: string }[]>([]);
  const [loadingRegions, setLoadingRegions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || mode !== "register") return;
    let active = true;
    setLoadingRegions(true);
    void regions()
      .then((items) => {
        if (active) setRegionOptions(items);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "No se pudieron cargar las regiones.");
        }
      })
      .finally(() => {
        if (active) setLoadingRegions(false);
      });
    return () => {
      active = false;
    };
  }, [open, mode, regions]);

  function changeMode(next: AuthMode) {
    setMode(next);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    setSaving(true);
    setError("");
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        const role = String(form.get("role")) as ApiRole;
        const regionId = String(form.get("region") || "");
        await register({
          nombre_completo: String(form.get("name")).trim(),
          email,
          password,
          rol: role,
          ...(regionId ? { region_id: Number(regionId) } : {}),
          ...(String(form.get("phone")).trim()
            ? { telefono: String(form.get("phone")).trim() }
            : {}),
        });
      }
      onClose();
      setMode("login");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo completar la solicitud.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !required) onClose();
      }}
    >
      <DialogContent className="coffee-dialog" showCloseButton={!required}>
        <DialogTitle>{mode === "login" ? "Iniciar sesión" : "Crear cuenta"}</DialogTitle>
        <DialogDescription>
          {mode === "login"
            ? "Accede a tus cosechas y sincroniza tus datos con el backend."
            : "Regístrate para empezar a gestionar tus cosechas."}
        </DialogDescription>

        <div className="mode-tabs" role="tablist" aria-label="Acceso a la plataforma">
          <Button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            variant={mode === "login" ? "secondary" : "ghost"}
            onClick={() => changeMode("login")}
          >
            <KeyRound />
            Iniciar sesión
          </Button>
          <Button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            variant={mode === "register" ? "secondary" : "ghost"}
            onClick={() => changeMode("register")}
          >
            <UserPlus />
            Crear cuenta
          </Button>
        </div>

        <form className="form-grid" onSubmit={(event) => void submit(event)}>
          {mode === "register" && (
            <>
              <label className="full">
                Nombre completo
                <input name="name" autoComplete="name" maxLength={150} required />
              </label>
              <label>
                Perfil
                <select
                  name="role"
                  value={selectedRole}
                  onChange={(event) => setSelectedRole(event.target.value as ApiRole)}
                  required
                >
                  {publicRoles.map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Región
                <select
                  name="region"
                  defaultValue=""
                  required={selectedRole === "productor"}
                  disabled={loadingRegions || regionOptions.length === 0}
                >
                  <option value="">
                    {loadingRegions
                      ? "Cargando regiones…"
                      : regionOptions.length
                        ? "Selecciona una región"
                        : "Sin regiones disponibles"}
                  </option>
                  {regionOptions.map((region) => (
                    <option key={region.id} value={region.id}>
                      {region.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="full">
                Teléfono <span>(opcional)</span>
                <input name="phone" type="tel" autoComplete="tel" maxLength={30} />
              </label>
            </>
          )}
          <label className="full">
            Correo electrónico
            <input name="email" type="email" autoComplete="email" maxLength={150} required />
          </label>
          <label className="full">
            Contraseña
            <input
              name="password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={mode === "register" ? 8 : undefined}
              required
            />
          </label>
          {error && (
            <p className="full text-destructive" role="alert">
              {error}
            </p>
          )}
          <div className="full form-actions">
            {!required && (
              <Button type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
            )}
            <Button type="submit" disabled={saving || loadingRegions}>
              {mode === "login" ? <KeyRound /> : <UserPlus />}
              {saving
                ? mode === "login"
                  ? "Conectando…"
                  : "Creando cuenta…"
                : mode === "login"
                  ? "Iniciar sesión"
                  : "Crear cuenta"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
