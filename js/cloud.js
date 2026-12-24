'use strict';

// ============================================================================
// MÓDULO CLOUD: AUTENTICACIÓN DE ORGANIZADOR + SINCRONIZACIÓN + LINK EN VIVO
// Funciona con Supabase JS v2 (CDN) manteniendo localStorage como respaldo offline.
// ============================================================================

const CLOUD_META_KEY = 'padel_cloud_meta_v1';
const SHARE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const cloudState = {
    client: null,
    configured: false,
    user: null,
    profile: null,
    activeTournamentId: null,
    shareCode: null,
    editToken: null,
    isPublic: true,
    syncStatus: 'idle', // 'idle' | 'syncing' | 'synced' | 'offline' | 'error' | 'blocked'
    lastSyncedAt: null,
    pendingSyncTimer: null,
    hasPendingSync: false,
    viewerMode: false,
    viewerCode: null,
    viewerChannel: null,
    viewerPollTimer: null,
    viewerLastUpdatedAt: null,
    viewerTitle: ''
};

function ensureLiveEditToken() {
    if (cloudState.editToken && cloudState.editToken.length >= 24) {
        return cloudState.editToken;
    }
    const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const arr = (window.crypto && window.crypto.getRandomValues)
        ? window.crypto.getRandomValues(new Uint8Array(32))
        : Array.from({ length: 32 }, () => Math.floor(Math.random() * 256));
    let token = '';
    for (let i = 0; i < 32; i++) {
        token += alphabet[arr[i] % alphabet.length];
    }
    cloudState.editToken = token;
    saveCloudMeta();
    return token;
}

function loadCloudMeta() {
    try {
        const raw = localStorage.getItem(CLOUD_META_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
            cloudState.activeTournamentId = parsed.activeTournamentId || null;
            cloudState.shareCode = parsed.shareCode || null;
            cloudState.editToken = parsed.editToken || null;
            cloudState.isPublic = parsed.isPublic !== false;
        }
    } catch (e) {}
}

function saveCloudMeta() {
    try {
        localStorage.setItem(CLOUD_META_KEY, JSON.stringify({
            activeTournamentId: cloudState.activeTournamentId,
            shareCode: cloudState.shareCode,
            editToken: cloudState.editToken,
            isPublic: cloudState.isPublic
        }));
    } catch (e) {}
}

function clearCloudTournamentLink() {
    cloudState.activeTournamentId = null;
    cloudState.shareCode = null;
    cloudState.isPublic = true;
    saveCloudMeta();
    updateCloudHeaderUI();
}

function isCloudAuthEnabled() {
    const cfg = window.PADEL_CLOUD_CONFIG || {};
    return cfg.authEnabled === true;
}

function isCloudConfigured() {
    const cfg = window.PADEL_CLOUD_CONFIG || {};
    return !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase && typeof window.supabase.createClient === 'function');
}

function isOrganizerAccountActive(profile = cloudState.profile) {
    if (!profile || profile.active !== true) return false;
    if (!profile.expires_at) return true;
    const exp = new Date(profile.expires_at).getTime();
    return Number.isFinite(exp) && exp > Date.now();
}

function isCloudViewerMode() {
    return !!cloudState.viewerMode;
}

function generateShareCode(length = 6) {
    let out = '';
    const arr = (window.crypto && window.crypto.getRandomValues)
        ? window.crypto.getRandomValues(new Uint8Array(length))
        : Array.from({ length }, () => Math.floor(Math.random() * 256));
    for (let i = 0; i < length; i++) {
        out += SHARE_CODE_ALPHABET[arr[i] % SHARE_CODE_ALPHABET.length];
    }
    return out;
}

function getLiveShareUrl(code = cloudState.shareCode) {
    if (!code) return '';
    const base = window.location.origin + window.location.pathname;
    return `${base}?t=${encodeURIComponent(code)}`;
}

function getCurrentTournamentTitleForCloud(sourceState = state) {
    if (sourceState.activeMode === 'doubles') {
        const dbl = sourceState.dbl || {};
        return (dbl.title || dbl.exportTitle || '').trim() || `Duplas (${dbl.pairsCount} parejas)`;
    }
    const ind = sourceState.ind || {};
    const pts = (ind.pointsTarget || 0) > 0 ? `a ${ind.pointsTarget} pts` : 'libre';
    return (ind.title || ind.exportTitle || '').trim() || `Americano (${(ind.players || []).length} jugadores • ${pts})`;
}

async function initCloud() {
    loadCloudMeta();
    const editToken = ensureLiveEditToken();

    const params = new URLSearchParams(window.location.search);
    const viewerCode = (params.get('t') || '').trim().toUpperCase();

    cloudState.configured = isCloudConfigured();
    if (cloudState.configured) {
        const cfg = window.PADEL_CLOUD_CONFIG;
        cloudState.client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
            auth: {
                persistSession: isCloudAuthEnabled(),
                autoRefreshToken: isCloudAuthEnabled()
            },
            global: {
                headers: {
                    'x-edit-token': editToken
                }
            }
        });
    }

    window.addEventListener('online', () => {
        const canPush = isCloudAuthEnabled()
            ? (cloudState.client && cloudState.user && isOrganizerAccountActive())
            : (cloudState.client && cloudState.shareCode);
        if (cloudState.hasPendingSync && canPush) {
            pushTournamentToCloudNow();
        }
        updateCloudHeaderUI();
    });

    window.addEventListener('offline', () => {
        if (cloudState.user || cloudState.shareCode) {
            cloudState.syncStatus = 'offline';
            updateCloudHeaderUI();
        }
    });

    if (viewerCode) {
        await startCloudViewerMode(viewerCode);
        return true;
    }

    if (!isCloudAuthEnabled()) {
        updateCloudHeaderUI();
        applyAuthGateUI();
        return false;
    }

    if (cloudState.client) {
        try {
            const { data } = await cloudState.client.auth.getSession();
            if (data && data.session && data.session.user) {
                cloudState.user = data.session.user;
                await refreshOrganizerProfile();
            }
        } catch (e) {}

        cloudState.client.auth.onAuthStateChange(async (_event, session) => {
            cloudState.user = (session && session.user) ? session.user : null;
            if (cloudState.user) {
                await refreshOrganizerProfile();
            } else {
                cloudState.profile = null;
                cloudState.syncStatus = 'idle';
            }
            updateCloudHeaderUI();
            renderCloudModalState();
            applyAuthGateUI();
        });
    }

    updateCloudHeaderUI();
    applyAuthGateUI();
    return false;
}

let gateAuthMode = 'login';

function toggleGateAuthMode() {
    gateAuthMode = gateAuthMode === 'login' ? 'signup' : 'login';
    const clubWrap = document.getElementById('gate-club-wrapper');
    const submitBtn = document.getElementById('btn-gate-login');
    const toggleBtn = document.getElementById('btn-gate-toggle-mode');
    const errEl = document.getElementById('gate-auth-error');
    const infoEl = document.getElementById('gate-auth-info');
    if (errEl) errEl.classList.add('hidden');
    if (infoEl) infoEl.classList.add('hidden');

    if (gateAuthMode === 'signup') {
        if (clubWrap) clubWrap.classList.remove('hidden');
        if (submitBtn) submitBtn.textContent = 'Crear cuenta';
        if (toggleBtn) toggleBtn.textContent = 'Ya tengo cuenta — Ingresar';
    } else {
        if (clubWrap) clubWrap.classList.add('hidden');
        if (submitBtn) submitBtn.textContent = 'Ingresar';
        if (toggleBtn) toggleBtn.textContent = '¿No tenés cuenta? Crear cuenta';
    }
}

function shouldShowLoginGate() {
    return isCloudAuthEnabled() && !cloudState.viewerMode && cloudState.configured && !cloudState.user;
}

function applyAuthGateUI() {
    const gateView = document.getElementById('login-gate-view');
    const header = document.getElementById('app-header');
    const setupView = document.getElementById('setup-view');
    const indView = document.getElementById('individual-view');
    const dblView = document.getElementById('doubles-view');
    const timerBar = document.getElementById('round-timer-bar');

    if (cloudState.viewerMode) {
        if (gateView) gateView.classList.add('hidden');
        return;
    }

    if (shouldShowLoginGate()) {
        if (gateView) gateView.classList.remove('hidden');
        if (header) header.classList.add('hidden');
        if (setupView) setupView.classList.add('hidden');
        if (indView) indView.classList.add('hidden');
        if (dblView) dblView.classList.add('hidden');
        if (timerBar) timerBar.classList.add('hidden');
        return;
    }

    if (gateView) gateView.classList.add('hidden');
    if (header) header.classList.remove('hidden');

    const anyMainVisible = (setupView && !setupView.classList.contains('hidden'))
        || (indView && !indView.classList.contains('hidden'))
        || (dblView && !dblView.classList.contains('hidden'));

    if (!anyMainVisible) {
        if (state.activeMode === 'doubles' && state.dbl.started) {
            showDoublesView();
        } else if (state.activeMode === 'individual' && state.ind.started) {
            fillIndFreeCourts();
            showIndividualView();
        } else {
            showSetupView();
        }
    }
}

async function handleGateAuthSubmit(event) {
    event.preventDefault();
    const email = (document.getElementById('gate-email-input').value || '').trim();
    const password = (document.getElementById('gate-password-input').value || '');
    const clubName = (document.getElementById('gate-club-input')?.value || '').trim();
    const errEl = document.getElementById('gate-auth-error');
    const errTxt = document.getElementById('gate-auth-error-text');
    const infoEl = document.getElementById('gate-auth-info');
    const infoTxt = document.getElementById('gate-auth-info-text');
    const btn = document.getElementById('btn-gate-login');

    if (errEl) errEl.classList.add('hidden');
    if (infoEl) infoEl.classList.add('hidden');

    if (!email || password.length < 6) {
        if (errTxt) errTxt.textContent = 'Ingresá un email válido y una contraseña de al menos 6 caracteres.';
        if (errEl) errEl.classList.remove('hidden');
        return;
    }

    if (btn) btn.disabled = true;
    try {
        if (gateAuthMode === 'signup') {
            const { data, error } = await cloudState.client.auth.signUp({
                email,
                password,
                options: { data: { club_name: clubName } }
            });
            if (error) throw error;
            if (data && data.session) {
                showToast('¡Cuenta creada y sesión iniciada!');
            } else {
                if (infoTxt) infoTxt.textContent = 'Cuenta creada. Revisá tu correo para confirmarla y luego iniciá sesión.';
                if (infoEl) infoEl.classList.remove('hidden');
                gateAuthMode = 'login';
                const clubWrap = document.getElementById('gate-club-wrapper');
                const toggleBtn = document.getElementById('btn-gate-toggle-mode');
                if (clubWrap) clubWrap.classList.add('hidden');
                if (btn) btn.textContent = 'Ingresar';
                if (toggleBtn) toggleBtn.textContent = '¿No tenés cuenta? Crear cuenta';
            }
        } else {
            const { error } = await cloudState.client.auth.signInWithPassword({ email, password });
            if (error) throw error;
            showToast('Sesión iniciada.');
        }
    } catch (e) {
        if (errTxt) errTxt.textContent = e.message || 'No se pudo autenticar.';
        if (errEl) errEl.classList.remove('hidden');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function refreshOrganizerProfile() {
    if (!cloudState.client || !cloudState.user) {
        cloudState.profile = null;
        return null;
    }
    try {
        const { data, error } = await cloudState.client
            .from('profiles')
            .select('id, email, club_name, active, expires_at')
            .eq('id', cloudState.user.id)
            .single();
        if (error) {
            console.warn('Error al leer perfil:', error.message || error);
        } else if (data) {
            cloudState.profile = data;
            cloudState.syncStatus = isOrganizerAccountActive(data) ? (navigator.onLine ? 'idle' : 'offline') : 'blocked';
        }
    } catch (e) {
        console.warn('Excepción al leer perfil:', e);
    }
    updateCloudHeaderUI();
    return cloudState.profile;
}

function scheduleCloudSync() {
    if (cloudState.viewerMode) return;
    if (!cloudState.client) return;
    const hasStarted = !!(state.ind.started || state.dbl.started);
    if (!hasStarted) return;

    if (isCloudAuthEnabled()) {
        if (!cloudState.user) return;
        if (!isOrganizerAccountActive()) {
            cloudState.syncStatus = 'blocked';
            updateCloudHeaderUI();
            return;
        }
    } else if (!cloudState.shareCode) {
        // En modo libre, solo sincroniza automáticamente si ya se generó un Link/QR para este torneo
        return;
    }

    if (!navigator.onLine) {
        cloudState.hasPendingSync = true;
        cloudState.syncStatus = 'offline';
        updateCloudHeaderUI();
        return;
    }

    cloudState.hasPendingSync = true;
    if (cloudState.pendingSyncTimer) {
        clearTimeout(cloudState.pendingSyncTimer);
    }
    cloudState.pendingSyncTimer = setTimeout(() => {
        pushTournamentToCloudNow();
    }, 1000);
}

async function pushLiveShareToCloud(forceCreate = false) {
    const editToken = ensureLiveEditToken();
    const isNew = forceCreate || !cloudState.shareCode;
    if (isNew) {
        cloudState.shareCode = generateShareCode(6);
    }

    const basePayload = {
        title: getCurrentTournamentTitleForCloud(state),
        mode: state.activeMode === 'doubles' ? 'doubles' : 'individual',
        is_public: cloudState.isPublic,
        data: JSON.parse(JSON.stringify(state))
    };

    try {
        let res;
        if (!isNew) {
            res = await cloudState.client
                .from('live_shares')
                .update(basePayload)
                .eq('share_code', cloudState.shareCode)
                .select('share_code, is_public, updated_at')
                .single();
        } else {
            res = await cloudState.client
                .from('live_shares')
                .insert({
                    share_code: cloudState.shareCode,
                    edit_token: editToken,
                    ...basePayload
                })
                .select('share_code, is_public, updated_at')
                .single();
        }

        if (res.error) {
            if (!isNew && res.error.code === 'PGRST116') {
                cloudState.shareCode = null;
                return pushLiveShareToCloud(true);
            }
            cloudState.syncStatus = 'error';
            updateCloudHeaderUI();
            return { ok: false, reason: res.error.message || 'No se pudo publicar el link en vivo.' };
        }

        cloudState.shareCode = res.data.share_code;
        cloudState.isPublic = res.data.is_public;
        cloudState.lastSyncedAt = res.data.updated_at || new Date().toISOString();
        cloudState.hasPendingSync = false;
        cloudState.syncStatus = 'synced';
        saveCloudMeta();
        updateCloudHeaderUI();
        return { ok: true, data: res.data };
    } catch (e) {
        cloudState.syncStatus = 'error';
        cloudState.hasPendingSync = true;
        updateCloudHeaderUI();
        return { ok: false, reason: 'Error de red al publicar el link en vivo.' };
    }
}

async function pushTournamentToCloudNow(forceCreate = false) {
    if (cloudState.viewerMode) return { ok: false, reason: 'Modo solo lectura.' };
    if (!cloudState.configured || !cloudState.client) {
        return { ok: false, reason: 'Supabase no está configurado en js/config.js.' };
    }
    if (!navigator.onLine) {
        cloudState.hasPendingSync = true;
        cloudState.syncStatus = 'offline';
        updateCloudHeaderUI();
        return { ok: false, reason: 'Sin conexión. Se sincronizará cuando vuelva internet.' };
    }

    cloudState.syncStatus = 'syncing';
    updateCloudHeaderUI();

    if (!isCloudAuthEnabled()) {
        return pushLiveShareToCloud(forceCreate);
    }

    if (!cloudState.user) {
        return { ok: false, reason: 'Iniciá sesión para sincronizar el torneo.' };
    }
    if (!isOrganizerAccountActive()) {
        cloudState.syncStatus = 'blocked';
        updateCloudHeaderUI();
        return { ok: false, reason: 'Tu cuenta no está activa o venció.' };
    }

    if (!cloudState.shareCode || forceCreate) {
        cloudState.shareCode = generateShareCode(6);
    }

    const payload = {
        owner_id: cloudState.user.id,
        share_code: cloudState.shareCode,
        title: getCurrentTournamentTitleForCloud(state),
        mode: state.activeMode === 'doubles' ? 'doubles' : 'individual',
        is_public: cloudState.isPublic,
        data: JSON.parse(JSON.stringify(state))
    };

    try {
        let res;
        if (cloudState.activeTournamentId && !forceCreate) {
            res = await cloudState.client
                .from('tournaments')
                .update(payload)
                .eq('id', cloudState.activeTournamentId)
                .eq('owner_id', cloudState.user.id)
                .select('id, share_code, is_public, updated_at')
                .single();
        } else {
            res = await cloudState.client
                .from('tournaments')
                .insert(payload)
                .select('id, share_code, is_public, updated_at')
                .single();
        }

        if (res.error) {
            // Si el torneo remoto fue borrado o cambió de id, reintentar creando uno nuevo
            if (cloudState.activeTournamentId && !forceCreate && res.error.code === 'PGRST116') {
                cloudState.activeTournamentId = null;
                return pushTournamentToCloudNow(true);
            }
            cloudState.syncStatus = 'error';
            updateCloudHeaderUI();
            return { ok: false, reason: res.error.message || 'No se pudo guardar en la nube.' };
        }

        cloudState.activeTournamentId = res.data.id;
        cloudState.shareCode = res.data.share_code;
        cloudState.isPublic = res.data.is_public;
        cloudState.lastSyncedAt = res.data.updated_at || new Date().toISOString();
        cloudState.hasPendingSync = false;
        cloudState.syncStatus = 'synced';
        saveCloudMeta();
        updateCloudHeaderUI();
        return { ok: true, data: res.data };
    } catch (e) {
        cloudState.syncStatus = 'error';
        cloudState.hasPendingSync = true;
        updateCloudHeaderUI();
        return { ok: false, reason: 'Error de red al sincronizar.' };
    }
}

async function toggleCloudTournamentPublic(nextValue) {
    cloudState.isPublic = !!nextValue;
    saveCloudMeta();
    const res = await pushTournamentToCloudNow();
    if (res.ok) {
        showToast(cloudState.isPublic ? 'Link en vivo habilitado.' : 'Link en vivo pausado.');
    } else {
        showToast(res.reason || 'No se pudo actualizar la visibilidad.');
    }
    renderLiveShareModal();
}

async function fetchMyCloudTournaments() {
    if (!cloudState.client || !cloudState.user) return [];
    try {
        const { data, error } = await cloudState.client
            .from('tournaments')
            .select('id, share_code, title, mode, is_public, updated_at')
            .eq('owner_id', cloudState.user.id)
            .order('updated_at', { ascending: false })
            .limit(20);
        if (error || !Array.isArray(data)) return [];
        return data;
    } catch (e) {
        return [];
    }
}

async function loadCloudTournamentById(tournamentId) {
    if (!cloudState.client || !cloudState.user) return;
    try {
        const { data, error } = await cloudState.client
            .from('tournaments')
            .select('id, share_code, is_public, data, updated_at')
            .eq('id', tournamentId)
            .eq('owner_id', cloudState.user.id)
            .single();
        if (error || !data || !data.data) {
            showToast('No se pudo cargar el torneo de la nube.');
            return;
        }
        applyParsedState(data.data);
        indEditingMatchId = null;
        indScoreDrafts = {};
        cloudState.activeTournamentId = data.id;
        cloudState.shareCode = data.share_code;
        cloudState.isPublic = data.is_public;
        cloudState.lastSyncedAt = data.updated_at || new Date().toISOString();
        cloudState.syncStatus = 'synced';
        saveCloudMeta();
        saveState();
        closeCloudModal();

        if (state.activeMode === 'doubles' && state.dbl.started) {
            showDoublesView();
        } else if (state.activeMode === 'individual' && state.ind.started) {
            fillIndFreeCourts();
            showIndividualView();
        } else {
            showSetupView();
        }
        showToast('Torneo cargado desde la nube.');
    } catch (e) {
        showToast('Error al cargar el torneo.');
    }
}

// ============================================================================
// MODO ESPECTADOR / TV EN VIVO (?t=CODIGO)
// ============================================================================
async function startCloudViewerMode(shareCode) {
    cloudState.viewerMode = true;
    cloudState.viewerCode = shareCode;

    // Ocultar controles de organizador
    const actions = document.getElementById('header-actions');
    if (actions) actions.classList.add('hidden');
    const setupView = document.getElementById('setup-view');
    if (setupView) setupView.classList.add('hidden');
    const indView = document.getElementById('individual-view');
    if (indView) indView.classList.add('hidden');
    const dblView = document.getElementById('doubles-view');
    if (dblView) dblView.classList.add('hidden');

    const overlay = document.getElementById('tv-mode-overlay');
    const titleEl = document.getElementById('tv-title');
    const subEl = document.getElementById('tv-subtitle');
    const bodyEl = document.getElementById('tv-body');
    const exitBtn = document.getElementById('tv-exit-btn');

    if (exitBtn) {
        exitBtn.innerHTML = '<i class="fa-solid fa-rotate"></i> Actualizar';
        exitBtn.onclick = () => fetchAndRenderViewerTournament(shareCode);
    }

    if (overlay) {
        overlay.classList.remove('hidden');
        syncBodyScrollLock();
    }

    if (!cloudState.configured || !cloudState.client) {
        if (titleEl) titleEl.textContent = 'Transmisión en vivo';
        if (subEl) subEl.textContent = `Código: ${shareCode}`;
        if (bodyEl) {
            bodyEl.innerHTML = `<div class="rounded-2xl bg-padel-card border border-amber-500/40 p-8 text-center space-y-2">
                <i class="fa-solid fa-cloud text-3xl text-amber-300"></i>
                <h3 class="text-lg font-black text-white">Nube no configurada</h3>
                <p class="text-sm text-slate-400">Falta completar Supabase URL y Key en <code>js/config.js</code>.</p>
            </div>`;
        }
        return;
    }

    await fetchAndRenderViewerTournament(shareCode);
    subscribeViewerRealtime(shareCode);
    startViewerAutoRefresh(shareCode);
}

function startViewerAutoRefresh(shareCode) {
    if (cloudState.viewerPollTimer) {
        clearInterval(cloudState.viewerPollTimer);
        cloudState.viewerPollTimer = null;
    }
    cloudState.viewerPollTimer = setInterval(() => {
        if (!document.hidden && cloudState.viewerMode && navigator.onLine) {
            fetchAndRenderViewerTournament(shareCode, true);
        }
    }, 8000);

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && cloudState.viewerMode && navigator.onLine) {
            fetchAndRenderViewerTournament(shareCode, true);
        }
    });
}

async function fetchAndRenderViewerTournament(shareCode, silentIfUnchanged = false) {
    const titleEl = document.getElementById('tv-title');
    const subEl = document.getElementById('tv-subtitle');
    const bodyEl = document.getElementById('tv-body');

    try {
        let data = null;
        const primaryTable = isCloudAuthEnabled() ? 'tournaments' : 'live_shares';
        const fallbackTable = isCloudAuthEnabled() ? 'live_shares' : 'tournaments';

        const r1 = await cloudState.client
            .from(primaryTable)
            .select('title, data, updated_at, is_public')
            .eq('share_code', shareCode)
            .eq('is_public', true)
            .maybeSingle();

        if (r1.data && r1.data.data) {
            data = r1.data;
        } else {
            const r2 = await cloudState.client
                .from(fallbackTable)
                .select('title, data, updated_at, is_public')
                .eq('share_code', shareCode)
                .eq('is_public', true)
                .maybeSingle();
            if (r2.data && r2.data.data) {
                data = r2.data;
            }
        }

        if (!data || !data.data) {
            if (silentIfUnchanged && cloudState.viewerLastUpdatedAt) return;
            if (titleEl) titleEl.textContent = 'Torneo no disponible';
            if (subEl) subEl.textContent = `Código: ${shareCode}`;
            if (bodyEl) {
                bodyEl.innerHTML = `<div class="rounded-2xl bg-padel-card border border-slate-700 p-8 text-center space-y-2">
                    <i class="fa-solid fa-lock text-3xl text-slate-400"></i>
                    <h3 class="text-lg font-black text-white">No se encontró este torneo en vivo</h3>
                    <p class="text-sm text-slate-400">Verificá el código o pedile al organizador que habilite el link público.</p>
                </div>`;
            }
            return;
        }

        if (silentIfUnchanged && data.updated_at && data.updated_at === cloudState.viewerLastUpdatedAt) {
            return;
        }

        cloudState.viewerLastUpdatedAt = data.updated_at || null;
        applyParsedState(data.data);
        cloudState.viewerTitle = data.title || '';
        tvModeActive = true;
        renderTvModeContent();
        if (subEl) {
            const stamp = data.updated_at ? new Date(data.updated_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '';
            subEl.textContent = `${subEl.textContent} • EN VIVO${stamp ? ` (${stamp})` : ''}`;
        }
    } catch (e) {
        if (silentIfUnchanged) return;
        if (bodyEl) {
            bodyEl.innerHTML = `<div class="rounded-2xl bg-padel-card border border-rose-500/40 p-8 text-center text-sm text-rose-200">
                No se pudo conectar para cargar el torneo. Revisá tu conexión e intentá actualizar.
            </div>`;
        }
    }
}

function subscribeViewerRealtime(shareCode) {
    if (!cloudState.client || cloudState.viewerChannel) return;
    const handleRealtimePayload = (payload) => {
        if (payload && payload.new && payload.new.is_public && payload.new.data) {
            applyParsedState(payload.new.data);
            tvModeActive = true;
            renderTvModeContent();
            const subEl = document.getElementById('tv-subtitle');
            if (subEl && payload.new.updated_at) {
                const stamp = new Date(payload.new.updated_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
                subEl.textContent = `${subEl.textContent} • EN VIVO (${stamp})`;
            }
        } else if (payload && payload.new && payload.new.is_public === false) {
            fetchAndRenderViewerTournament(shareCode);
        }
    };

    cloudState.viewerChannel = cloudState.client
        .channel(`live-tournament-${shareCode}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_shares', filter: `share_code=eq.${shareCode}` }, handleRealtimePayload)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tournaments', filter: `share_code=eq.${shareCode}` }, handleRealtimePayload)
        .subscribe();
}

// ============================================================================
// AUTENTICACIÓN (LOGIN / REGISTRO / LOGOUT)
// ============================================================================
async function handleCloudAuthSubmit(event, mode) {
    event.preventDefault();
    const errEl = document.getElementById('cloud-auth-error');
    const errTxt = document.getElementById('cloud-auth-error-text');
    const btn = document.getElementById(mode === 'signup' ? 'btn-cloud-signup' : 'btn-cloud-login');
    const email = (document.getElementById('cloud-email-input').value || '').trim();
    const password = (document.getElementById('cloud-password-input').value || '');
    const clubName = (document.getElementById('cloud-club-input')?.value || '').trim();

    if (errEl) errEl.classList.add('hidden');
    if (!cloudState.configured || !cloudState.client) {
        if (errTxt) errTxt.textContent = 'Primero pegá tus credenciales de Supabase en js/config.js.';
        if (errEl) errEl.classList.remove('hidden');
        return;
    }
    if (!email || password.length < 6) {
        if (errTxt) errTxt.textContent = 'Ingresá un email válido y una contraseña de al menos 6 caracteres.';
        if (errEl) errEl.classList.remove('hidden');
        return;
    }

    if (btn) btn.disabled = true;
    try {
        if (mode === 'signup') {
            const { error } = await cloudState.client.auth.signUp({
                email,
                password,
                options: { data: { club_name: clubName } }
            });
            if (error) throw error;
            showToast('Cuenta creada. Revisá tu email si te pide confirmación y pedí la activación.');
        } else {
            const { error } = await cloudState.client.auth.signInWithPassword({ email, password });
            if (error) throw error;
            showToast('Sesión iniciada.');
        }
    } catch (e) {
        if (errTxt) errTxt.textContent = e.message || 'No se pudo autenticar.';
        if (errEl) errEl.classList.remove('hidden');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function handleCloudSignOut() {
    if (!cloudState.client) return;
    await cloudState.client.auth.signOut();
    cloudState.user = null;
    cloudState.profile = null;
    cloudState.syncStatus = 'idle';
    closeCloudModal();
    updateCloudHeaderUI();
    renderCloudModalState();
    applyAuthGateUI();
    showToast('Sesión cerrada.');
}

// ============================================================================
// UI: HEADER, MODAL DE CUENTA Y MODAL DE LINK EN VIVO / QR
// ============================================================================
function updateCloudHeaderUI() {
    const authEnabled = isCloudAuthEnabled();
    const showLiveShare = authEnabled || cloudState.configured;
    const accountBtn = document.getElementById('btn-cloud-account');
    const liveDesktopBtn = document.getElementById('btn-live-share-desktop');
    const liveMobileBtn = document.getElementById('btn-live-share-mobile');
    if (accountBtn) accountBtn.classList.toggle('hidden', !authEnabled);
    if (liveDesktopBtn) {
        liveDesktopBtn.classList.toggle('lg:flex', showLiveShare);
        liveDesktopBtn.classList.toggle('hidden', true);
    }
    if (liveMobileBtn) liveMobileBtn.classList.toggle('hidden', !showLiveShare);

    const btnLabel = document.getElementById('btn-cloud-account-label');
    const btnDot = document.getElementById('btn-cloud-status-dot');
    const saveBadge = document.getElementById('save-indicator');

    if (btnLabel && btnDot) {
        if (!cloudState.configured) {
            btnLabel.textContent = 'Cuenta';
            btnDot.className = 'w-2 h-2 rounded-full bg-slate-500';
        } else if (!cloudState.user) {
            btnLabel.textContent = 'Ingresar';
            btnDot.className = 'w-2 h-2 rounded-full bg-amber-400';
        } else if (!isOrganizerAccountActive()) {
            btnLabel.textContent = 'Inactiva';
            btnDot.className = 'w-2 h-2 rounded-full bg-rose-400';
        } else {
            btnLabel.textContent = cloudState.profile?.club_name || 'Pro';
            btnDot.className = cloudState.syncStatus === 'syncing'
                ? 'w-2 h-2 rounded-full bg-sky-400 animate-pulse'
                : (cloudState.syncStatus === 'offline'
                    ? 'w-2 h-2 rounded-full bg-amber-400'
                    : 'w-2 h-2 rounded-full bg-padel-accent');
        }
    }

    if (saveBadge && (state.ind.started || state.dbl.started)) {
        const hasCloudLive = cloudState.shareCode && (cloudState.user || !isCloudAuthEnabled());
        if (hasCloudLive && cloudState.syncStatus === 'synced') {
            saveBadge.innerHTML = '<i class="fa-solid fa-cloud-check mr-1"></i>En vivo';
        } else if (hasCloudLive && cloudState.syncStatus === 'syncing') {
            saveBadge.innerHTML = '<i class="fa-solid fa-rotate fa-spin mr-1"></i>Sincronizando';
        } else {
            saveBadge.innerHTML = '<i class="fa-solid fa-hard-drive mr-1"></i>Guardado local';
        }
    }
}

function openCloudModal() {
    const modal = document.getElementById('cloud-account-modal');
    if (!modal) return;
    renderCloudModalState();
    modal.classList.remove('hidden');
    syncBodyScrollLock();
    if (cloudState.configured && cloudState.user) {
        refreshOrganizerProfile().then(() => renderCloudModalState());
    }
}

function closeCloudModal() {
    const modal = document.getElementById('cloud-account-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    syncBodyScrollLock();
}

async function renderCloudModalState() {
    const unconfEl = document.getElementById('cloud-unconfigured-panel');
    const authEl = document.getElementById('cloud-auth-panel');
    const profileEl = document.getElementById('cloud-profile-panel');
    if (!unconfEl || !authEl || !profileEl) return;

    unconfEl.classList.toggle('hidden', cloudState.configured);
    authEl.classList.toggle('hidden', !cloudState.configured || !!cloudState.user);
    profileEl.classList.toggle('hidden', !cloudState.configured || !cloudState.user);

    if (!cloudState.configured || !cloudState.user) return;

    const emailEl = document.getElementById('cloud-profile-email');
    const badgeEl = document.getElementById('cloud-profile-status-badge');
    const expiresEl = document.getElementById('cloud-profile-expires');
    const listEl = document.getElementById('cloud-tournaments-list');

    if (emailEl) emailEl.textContent = cloudState.user.email || '';

    const active = isOrganizerAccountActive();
    if (badgeEl) {
        if (active) {
            badgeEl.className = 'text-[11px] font-black uppercase px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
            badgeEl.textContent = 'Activa';
        } else {
            badgeEl.className = 'text-[11px] font-black uppercase px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40';
            badgeEl.textContent = 'Pendiente / Vencida';
        }
    }

    if (expiresEl) {
        if (cloudState.profile && cloudState.profile.expires_at) {
            expiresEl.textContent = `Vence: ${new Date(cloudState.profile.expires_at).toLocaleDateString('es-AR')}`;
        } else {
            expiresEl.textContent = active ? 'Sin fecha de vencimiento' : 'Pedí activación para sincronizar y generar links en vivo';
        }
    }

    if (listEl) {
        listEl.innerHTML = '<p class="text-xs text-slate-400 py-3 text-center">Cargando tus torneos en la nube...</p>';
        const items = await fetchMyCloudTournaments();
        if (!items.length) {
            listEl.innerHTML = '<p class="text-xs text-slate-400 py-3 text-center">Todavía no tenés torneos sincronizados en la nube.</p>';
        } else {
            listEl.innerHTML = items.map(item => `
                <div data-cloud-tournament-id="${escapeHtml(item.id)}" class="rounded-xl bg-padel-dark/90 border border-slate-700 p-3 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                        <div class="flex items-center gap-2">
                            <span class="text-[10px] font-black uppercase px-1.5 py-0.5 rounded ${item.mode === 'doubles' ? 'bg-sky-500/20 text-sky-300' : 'bg-padel-accent/20 text-padel-accent'}">${item.mode === 'doubles' ? 'Duplas' : 'Americano'}</span>
                            <span class="text-[10px] font-mono text-slate-400">${escapeHtml(item.share_code)}</span>
                        </div>
                        <div class="text-xs font-bold text-white truncate mt-1">${escapeHtml(item.title || 'Torneo')}</div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" onclick="loadCloudTournamentById('${item.id}')" class="px-3 py-1.5 rounded-lg bg-padel-accent hover:bg-padel-accentHover text-padel-dark text-xs font-extrabold cursor-pointer">
                            Abrir
                        </button>
                        <button type="button" onclick="deleteCloudTournamentById('${item.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/70 text-slate-400 hover:text-rose-200 text-xs cursor-pointer transition" title="Eliminar de la nube">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </div>
            `).join('');
        }
    }
}

async function deleteCloudTournamentById(tournamentId) {
    if (!cloudState.client || !cloudState.user) return;
    if (!isOrganizerAccountActive()) {
        showToast('Tu cuenta necesita estar activa para eliminar torneos en la nube.');
        return;
    }
    const ok = window.confirm('¿Eliminar este torneo de la nube? Su link en vivo dejará de funcionar (tu copia local/historial no se borra).');
    if (!ok) return;

    const rowEl = document.querySelector(`[data-cloud-tournament-id="${CSS && CSS.escape ? CSS.escape(tournamentId) : tournamentId}"]`);
    if (rowEl) {
        rowEl.style.opacity = '0.5';
        rowEl.style.pointerEvents = 'none';
    }

    try {
        if (cloudState.activeTournamentId === tournamentId && cloudState.pendingSyncTimer) {
            clearTimeout(cloudState.pendingSyncTimer);
            cloudState.pendingSyncTimer = null;
            cloudState.hasPendingSync = false;
        }

        const { error } = await cloudState.client
            .from('tournaments')
            .delete()
            .eq('id', tournamentId)
            .eq('owner_id', cloudState.user.id)
            .select('id');
        if (error) throw error;

        if (cloudState.activeTournamentId === tournamentId) {
            clearCloudTournamentLink();
            cloudState.syncStatus = 'idle';
            updateCloudHeaderUI();
        }

        if (rowEl) {
            rowEl.remove();
            const listEl = document.getElementById('cloud-tournaments-list');
            if (listEl && !listEl.querySelector('[data-cloud-tournament-id]')) {
                listEl.innerHTML = '<p class="text-xs text-slate-400 py-3 text-center">Todavía no tenés torneos sincronizados en la nube.</p>';
            }
        } else {
            await renderCloudModalState();
        }
        showToast('Torneo eliminado de la nube.');
    } catch (e) {
        if (rowEl) {
            rowEl.style.opacity = '';
            rowEl.style.pointerEvents = '';
        }
        showToast(e.message || 'No se pudo eliminar el torneo de la nube.');
    }
}

async function openLiveShareModal() {
    const modal = document.getElementById('live-share-modal');
    if (!modal) return;

    if (!cloudState.configured) {
        showToast('Configurá Supabase en js/config.js para usar links en vivo.');
        return;
    }

    if (isCloudAuthEnabled() && (!cloudState.user || !isOrganizerAccountActive())) {
        openCloudModal();
        showToast(!cloudState.user ? 'Iniciá sesión para publicar tu link en vivo.' : 'Tu cuenta necesita estar activa para publicar.');
        return;
    }

    const hasStarted = !!(state.ind.started || state.dbl.started);
    if (!hasStarted) {
        showToast('Primero iniciá un torneo para compartir el link en vivo.');
        return;
    }

    modal.classList.remove('hidden');
    syncBodyScrollLock();
    renderLiveShareModal();

    if (isCloudAuthEnabled()) {
        if (!cloudState.activeTournamentId || cloudState.hasPendingSync) {
            await pushTournamentToCloudNow();
            renderLiveShareModal();
        }
    } else if (!cloudState.shareCode || cloudState.hasPendingSync || cloudState.syncStatus !== 'synced') {
        await pushTournamentToCloudNow();
        renderLiveShareModal();
    }
}

function closeLiveShareModal() {
    const modal = document.getElementById('live-share-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    syncBodyScrollLock();
}

function renderLiveShareModal() {
    const urlInput = document.getElementById('live-share-url-input');
    const codeEl = document.getElementById('live-share-code');
    const qrImg = document.getElementById('live-share-qr-img');
    const toggleBtn = document.getElementById('live-share-toggle-public-btn');

    const url = getLiveShareUrl();
    if (urlInput) urlInput.value = url || 'Sincronizando...';
    if (codeEl) codeEl.textContent = cloudState.shareCode || '------';
    if (qrImg) {
        if (url) {
            qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encodeURIComponent(url)}`;
            qrImg.classList.remove('hidden');
        } else {
            qrImg.classList.add('hidden');
        }
    }
    if (toggleBtn) {
        toggleBtn.textContent = cloudState.isPublic ? 'Pausar link público' : 'Habilitar link público';
        toggleBtn.className = cloudState.isPublic
            ? 'px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-bold cursor-pointer'
            : 'px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 text-xs font-bold cursor-pointer';
    }
}

async function copyLiveShareUrl() {
    const url = getLiveShareUrl();
    if (!url) return;
    const ok = await copyTextToClipboard(url);
    showToast(ok ? '¡Link en vivo copiado!' : 'Copiá el link manualmente.');
}
