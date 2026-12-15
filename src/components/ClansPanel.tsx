import { useEffect, useState } from 'react';
import { Shield, Users, Send, LogOut, Plus } from 'lucide-react';
import {
  createClan,
  fetchClanById,
  fetchClanMembers,
  fetchClans,
  joinClan,
  leaveClan,
  sendClanMessage,
  subscribeClanMessages,
  type ClanDoc,
  type ClanMemberDoc,
  type ClanMessageDoc,
  type ClanRecruitRole,
  type PlayerProfile,
} from '../client/firebaseService';

interface ClansPanelProps {
  profile: PlayerProfile;
  isSignedIn: boolean;
  onClanChanged: (clanId?: string, clanTag?: string) => void;
  onRequireLogin: () => void;
}

const CLAN_COLORS = ['#F59E0B', '#38BDF8', '#EF4444', '#10B981', '#A855F7'];
const CLAN_EMBLEMS = ['Escudo', 'Lobo', 'Dragón', 'Corona', 'Rayo'];
const CLAN_ROLE_OPTIONS: ClanRecruitRole[] = ['Creador de contenido', 'Desarrollador', 'Creador', 'Editor', 'Streamer'];

export function ClansPanel({ profile, isSignedIn, onClanChanged, onRequireLogin }: ClansPanelProps) {
  const [clans, setClans] = useState<ClanDoc[]>([]);
  const [myClan, setMyClan] = useState<ClanDoc | null>(null);
  const [members, setMembers] = useState<ClanMemberDoc[]>([]);
  const [messages, setMessages] = useState<ClanMessageDoc[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newTag, setNewTag] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState(CLAN_COLORS[0]);
  const [newEmblem, setNewEmblem] = useState(CLAN_EMBLEMS[0]);
  const [newRequiredRoles, setNewRequiredRoles] = useState<ClanRecruitRole[]>([]);
  const [newMemberLimit, setNewMemberLimit] = useState(25);
  const [newOpenRecruitment, setNewOpenRecruitment] = useState(true);

  const loadClans = async () => {
    if (!isSignedIn) return;
    try {
      const list = await fetchClans();
      setClans(list);
      if (profile.clanId) {
        const found = await fetchClanById(profile.clanId);
        setMyClan(found);
        if (found) setMembers(await fetchClanMembers(found.id));
        else {
          setMembers([]);
          setErrMsg('No se pudo encontrar tu clan guardado. Comprueba tu conexión o vuelve a cargar.');
        }
      } else {
        setMyClan(null);
        setMembers([]);
        setMessages([]);
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'No se pudieron cargar los clanes.');
    }
  };

  useEffect(() => {
    loadClans();
  }, [isSignedIn, profile.clanId]);

  useEffect(() => {
    if (!isSignedIn || !myClan) return;
    const unsub = subscribeClanMessages(myClan.id, setMessages);
    return unsub;
  }, [isSignedIn, myClan?.id]);

  if (!isSignedIn) {
    return (
      <div className="bg-[#121721] border border-white/10 rounded-xl p-10 text-center max-w-lg mx-auto space-y-4">
        <Shield className="w-12 h-12 text-amber-400 mx-auto" />
        <h2 className="text-2xl font-display font-bold text-white">Clanes Competitivos</h2>
        <p className="text-sm text-slate-400">
          Conecta tu cuenta de Google para crear un clan con tu etiqueta [TAG], reclutar jugadores y competir en equipo.
        </p>
        <button
          onClick={onRequireLogin}
          className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-sm"
        >
          Conectar Cuenta Google
        </button>
      </div>
    );
  }

  const handleCreateClan = async () => {
    const cleanName = newName.trim();
    const cleanTag = newTag.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanName.length < 3 || cleanTag.length < 2 || cleanTag.length > 5) {
      setErrMsg('Ingresa un nombre (min 3 letras) y un TAG de 2 a 5 caracteres alfanuméricos.');
      return;
    }
    setBusy(true);
    setErrMsg(null);
    try {
      const created = await createClan(profile, {
        name: cleanName,
        tag: cleanTag,
        description: newDesc.trim() || 'Clan competitivo de CuboStrike',
        color: newColor,
        emblem: newEmblem,
        requiredRoles: newRequiredRoles,
        memberLimit: newMemberLimit,
        openRecruitment: newOpenRecruitment,
      });
      onClanChanged(created.id, created.tag);
      setCreating(false);
      setNewRequiredRoles([]);
      await loadClans();
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : 'No se pudo crear el clan');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (clan: ClanDoc) => {
    setBusy(true);
    setErrMsg(null);
    try {
      await joinClan(profile, clan);
      onClanChanged(clan.id, clan.tag);
      await loadClans();
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : 'No se pudo unir al clan');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!myClan) return;
    setBusy(true);
    try {
      await leaveClan(profile, myClan);
      onClanChanged('', '');
      await loadClans();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'No se pudo salir del clan.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendChat = async () => {
    if (!myClan || !chatInput.trim()) return;
    const msg = chatInput;
    setChatInput('');
    try {
      await sendClanMessage(myClan.id, profile, msg);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'No se pudo enviar el mensaje.');
      setChatInput(msg);
    }
  };

  return (
    <div className="space-y-6">
      {errMsg && (
        <div className="p-3 rounded-lg bg-red-950/70 border border-red-500/40 text-red-200 text-xs">{errMsg}</div>
      )}

      {myClan ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* My Clan Info + Roster */}
          <div className="lg:col-span-7 bg-[#121721] border border-white/10 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
              <div className="flex items-center gap-4">
                <div
                  className="w-14 h-14 rounded-xl flex items-center justify-center font-display font-bold text-lg text-black shrink-0"
                  style={{ backgroundColor: myClan.color }}
                >
                  [{myClan.tag}]
                </div>
                <div>
                  <h2 className="text-2xl font-display font-bold text-white">{myClan.name}</h2>
                  <p className="text-xs text-slate-400">
                    Emblema {myClan.emblem} · {myClan.memberCount}/{myClan.memberLimit || 50} Miembros · {myClan.totalMmr} MMR Total
                  </p>
                  <p className="text-sm text-slate-300 mt-1">{myClan.description}</p>
                  {myClan.requiredRoles?.length ? <div className="flex flex-wrap gap-1 mt-2">{myClan.requiredRoles.map((role) => <span key={role} className="px-2 py-0.5 rounded bg-sky-500/10 border border-sky-400/20 text-[10px] text-sky-300">Busca: {role}</span>)}</div> : null}
                </div>
              </div>
              <button
                disabled={busy}
                onClick={handleLeave}
                className="px-3 py-1.5 rounded-lg bg-red-950/70 hover:bg-red-900 border border-red-500/30 text-red-200 text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" /> Salir
              </button>
            </div>

            <div>
              <h3 className="text-sm font-display font-bold text-white mb-3 flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-400" /> Miembros del Clan
              </h3>
              <div className="space-y-2">
                {members.map((m) => (
                  <div
                    key={m.uid}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{m.username}</span>
                      <span className="text-slate-400">· {m.role === 'leader' ? 'Líder' : m.role === 'officer' ? 'Oficial' : 'Miembro'}</span>
                    </div>
                    <span className="font-mono-num text-amber-400 font-bold">{m.mmr} MMR</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Real-Time Clan Chat */}
          <div className="lg:col-span-5 bg-[#121721] border border-white/10 rounded-xl p-5 flex flex-col h-[420px]">
            <h3 className="text-base font-display font-bold text-white mb-3 pb-2 border-b border-white/10">
              Chat Privado del Clan
            </h3>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 mb-3">
              {messages.map((m) => (
                <div key={m.id} className="p-2.5 rounded-lg bg-[#0B0E14] border border-white/5 text-xs">
                  <span className="text-amber-400 font-semibold">{m.authorName}: </span>
                  <span className="text-slate-200">{m.text}</span>
                </div>
              ))}
              {messages.length === 0 && (
                <p className="text-xs text-slate-500 text-center mt-8">No hay mensajes aún. Coordina tu próxima partida.</p>
              )}
            </div>
            <div className="flex gap-2">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                placeholder="Mensaje al clan..."
                className="flex-1 px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none focus:border-amber-500"
              />
              <button
                onClick={handleSendChat}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-display font-bold text-white">Directorio de Clanes</h2>
              <p className="text-xs text-slate-400">Únete a un escuadrón o funda el tuyo para lucir tu [TAG] en partida.</p>
            </div>
            <button
              onClick={() => setCreating((v) => !v)}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Crear Clan
            </button>
          </div>

          {creating && (
            <div className="bg-[#121721] border border-amber-500/40 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Nombre del Clan</label>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej: Titanes Voxel"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">TAG (2-5 letras mayúsculas)</label>
                <input
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value.toUpperCase())}
                  maxLength={5}
                  placeholder="VOX"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none font-mono-num"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-xs text-slate-400 block mb-1">Descripción</label>
                <input
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Buscamos jugadores activos para Competitivo 5v5..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Color del Escudo</label>
                <div className="flex gap-2">
                  {CLAN_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setNewColor(c)}
                      className={`w-7 h-7 rounded border-2 ${newColor === c ? 'border-white' : 'border-transparent'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Emblema</label>
                <div className="flex flex-wrap gap-1.5">
                  {CLAN_EMBLEMS.map((em) => (
                    <button
                      key={em}
                      onClick={() => setNewEmblem(em)}
                      className={`px-2.5 py-1 rounded text-xs font-semibold ${
                        newEmblem === em ? 'bg-amber-500 text-black' : 'bg-[#0B0E14] text-slate-300 border border-white/10'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
              <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 p-3 rounded-lg bg-[#0B0E14] border border-white/10">
                <div>
                  <label className="text-xs text-slate-300 block mb-2">Roles requeridos para entrar</label>
                  <div className="flex flex-wrap gap-2">
                    {CLAN_ROLE_OPTIONS.map((role) => (
                      <label key={role} className="flex items-center gap-2 text-[11px] text-slate-300 px-2.5 py-1.5 rounded bg-[#121721] border border-white/10 cursor-pointer">
                        <input type="checkbox" checked={newRequiredRoles.includes(role)}
                          onChange={(e) => setNewRequiredRoles((current) => e.target.checked ? [...current, role] : current.filter((item) => item !== role))}
                          className="accent-amber-500" />
                        {role}
                      </label>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">Los perfiles deberán tener al menos una etiqueta coincidente asignada por el Creador.</p>
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Límite de miembros (5–50)</label>
                    <input type="number" min={5} max={50} value={newMemberLimit}
                      onChange={(e) => setNewMemberLimit(Math.max(5, Math.min(50, Number(e.target.value) || 5)))}
                      className="w-full px-3 py-2 rounded-lg bg-[#121721] border border-white/10 text-sm text-white outline-none" />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input type="checkbox" checked={newOpenRecruitment} onChange={(e) => setNewOpenRecruitment(e.target.checked)} className="accent-amber-500" />
                    Aceptar nuevos miembros
                  </label>
                </div>
              </div>
              <div className="md:col-span-2 flex justify-end gap-2">
                <button onClick={() => setCreating(false)} className="px-4 py-2 rounded bg-slate-800 text-xs text-white">
                  Cancelar
                </button>
                <button
                  disabled={busy}
                  onClick={handleCreateClan}
                  className="px-5 py-2 rounded bg-amber-500 text-black text-xs font-bold"
                >
                  Fundar Clan
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {clans.map((clan) => (
              <div
                key={clan.id}
                className="bg-[#121721] border border-white/10 rounded-xl p-5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div
                    className="w-12 h-12 rounded-lg flex items-center justify-center font-display font-bold text-sm text-black shrink-0"
                    style={{ backgroundColor: clan.color }}
                  >
                    {clan.tag}
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-display font-bold text-white truncate">{clan.name}</div>
                    <div className="text-xs text-slate-400">
                      {clan.memberCount}/{clan.memberLimit || 50} miembros · {clan.totalMmr} MMR
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">{clan.description}</div>
                    {clan.requiredRoles?.length ? <div className="flex flex-wrap gap-1 mt-1">{clan.requiredRoles.map((role) => <span key={role} className="px-1.5 py-0.5 rounded bg-sky-500/10 text-[9px] text-sky-300">{role}</span>)}</div> : null}
                    {clan.openRecruitment === false ? <div className="text-[10px] text-rose-300 mt-1">Reclutamiento cerrado</div> : null}
                  </div>
                </div>
                <button
                  disabled={busy || clan.openRecruitment === false || clan.memberCount >= (clan.memberLimit || 50)}
                  onClick={() => handleJoin(clan)}
                  className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-black text-xs font-bold shrink-0"
                >
                  Unirse
                </button>
              </div>
            ))}
            {clans.length === 0 && (
              <div className="md:col-span-2 p-8 text-center text-sm text-slate-400 bg-[#121721] border border-white/10 rounded-xl">
                Aún no hay clanes creados. ¡Sé el primero en fundar un clan competitivo!
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
