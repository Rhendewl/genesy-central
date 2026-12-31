"use client";

import { useEffect, useState } from "react";
import { useUsers } from "@/hooks/useUsers";
import { useCurrentMember } from "@/context/CurrentMemberContext";
import { Avatar } from "@/components/appointments/ResponsavelCrmSecao";
import type { AppointmentCalendar, UpdateAppointmentCalendar } from "@/types/appointments";

/** Quem recebe o aviso de agendamento: o responsável e, se quiser, o dono também. */
export function AvisosSecao({ calendar, onSave, onIrParaResponsavel }: { calendar: AppointmentCalendar; onSave: (p: UpdateAppointmentCalendar) => Promise<boolean>; onIrParaResponsavel: () => void }) {
  const { profiles } = useUsers();
  const { member } = useCurrentMember();
  const respId = calendar.settings?.responsavel?.profile_id ?? null;
  const resp = profiles.find((p) => p.id === respId) ?? null;
  const dono = profiles.find((p) => p.auth_user_id && p.auth_user_id === (member?.owner_id ?? "")) ?? profiles.find((p) => p.role === "admin") ?? null;
  const notif = calendar.settings?.notifications;
  const [donoTambem, setDonoTambem] = useState(notif?.dono_tambem !== false);
  useEffect(() => { setDonoTambem(calendar.settings?.notifications?.dono_tambem !== false); }, [calendar]);

  const trocarDono = async () => {
    const v = !donoTambem;
    setDonoTambem(v);
    const base = { enabled: true, channels: ["pwa" as const], title: "Novo agendamento • {{calendar_name}}", body: "{{lead_name}} agendou para {{appointment_date}} às {{appointment_time}}." };
    // Ligar "dono também" liga os avisos do dono; desligar só tira o dono.
    const ok = await onSave({ settings: { notifications: { ...base, ...notif, ...(v ? { enabled: true } : {}), dono_tambem: v } } });
    if (!ok) setDonoTambem(!v);
  };

  return (
    <div className="ag-sec">
      <div><h3>Quem recebe o aviso</h3><p className="ag-intro">Aviso no celular na hora em que alguém marca.</p></div>
      {resp ? (
        <div className="ag-linha"><Avatar nome={resp.full_name} id={resp.id} url={resp.avatar_url} /><span className="min-w-0"><b>{resp.full_name} (responsável)</b><small>Recebe sempre</small></span><button type="button" className="ag-b ag-b-s" onClick={onIrParaResponsavel}>Trocar</button></div>
      ) : (
        <div className="ag-linha"><span className="min-w-0"><b>Sem responsável</b><small>Defina quem atende essa agenda para o aviso ir direto pra pessoa.</small></span><button type="button" className="ag-b ag-b-s" onClick={onIrParaResponsavel}>Definir</button></div>
      )}
      {resp && (
        <button type="button" className="ag-linha" onClick={() => void trocarDono()} aria-pressed={donoTambem}>
          {dono && <Avatar nome={dono.full_name} id={dono.id} url={dono.avatar_url} />}
          <span className="min-w-0"><b>{dono ? `${dono.full_name} (dono)` : "Você"} também recebe</b><small>{donoTambem ? "Os dois recebem o aviso." : "Só o responsável recebe."}</small></span>
          <span className={`ag-sw${donoTambem ? " on" : ""}`} aria-hidden />
        </button>
      )}
    </div>
  );
}
