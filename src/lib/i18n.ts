import type { TournamentFormat } from './database.types';

export const t = {
  appName: 'Yu-Gi-Oh',
  appSubtitle: 'Gestor de torneos',

  nav: {
    dashboard: 'Inicio',
    players: 'Duelistas',
    tournaments: 'Torneos',
    leagues: 'Liga',
    rankings: 'Clasificación',
    admin: 'Admin',
    signOut: 'Salir',
    noPermissions: 'Sin permisos',
    adminAccess: 'Acceso administrador',
    signOutMobile: 'Cerrar sesión',
  },

  common: {
    cancel: 'Cancelar',
    create: 'Crear',
    save: 'Guardar',
    add: 'Agregar',
    apply: 'Aplicar',
    confirm: 'Confirmar',
    delete: 'Eliminar',
    viewAll: 'Ver todos',
    pts: 'pts',
    round: 'Ronda',
    unknown: 'Desconocido',
    saving: 'Guardando...',
    creating: 'Creando...',
    generating: 'Generando...',
    nameRequired: 'Nombre *',
    dateRequired: 'Fecha *',
    format: 'Formato',
    mode: 'Modo',
    points: 'Puntos',
    wins: 'Victorias',
    losses: 'Derrotas',
    ties: 'Empates',
    winShort: 'V',
    lossShort: 'D',
    tieShort: 'E',
    duelist: 'Duelista',
    duelists: 'Duelistas',
    tournaments: 'Torneos',
    allTournaments: 'Todos los torneos',
    vs: 'VS',
    done: 'Listo',
    tie: 'Empate',
  },

  readOnlyBanner:
    'Modo solo lectura. Inicia sesión como administrador para crear o modificar datos.',

  pwa: {
    installTitle: 'Instalar aplicación',
    installDescription: 'Añádela a tu pantalla de inicio para acceder más rápido.',
    installAction: 'Instalar',
    installLater: 'Ahora no',
    updateAvailable: 'Hay una nueva versión disponible.',
    updateAction: 'Actualizar',
  },

  dashboard: {
    title: 'Centro de torneos',
    subtitle: 'Puntos locales de Yu-Gi-Oh',
    description:
      'Consulta clasificaciones, gestiona torneos y registra resultados.',
    descriptionTie: 'empatar suma',
    pointsWin: '1 punto',
    pointsTie: '0 puntos',
    statTotalDuelists: 'Duelistas totales',
    statTournaments: 'Torneos',
    statActiveTournaments: 'Torneos activos',
    topDuelists: 'Mejores duelistas',
    recentTournaments: 'Torneos recientes',
    noPlayers: 'Aún no hay duelistas',
    noTournaments: 'Aún no hay torneos',
  },

  players: {
    title: 'Duelistas',
    registered: (n: number) => `${n} registrados`,
    addDuelist: 'Agregar duelista',
    searchPlaceholder: 'Buscar duelistas...',
    newDuelist: 'Nuevo duelista',
    photoUrl: 'URL de foto',
    namePlaceholder: 'Yugi Muto',
    since: (date: string) => `Desde ${date}`,
    viewProfile: 'Ver perfil →',
    noSearchResults: 'Ningún duelista coincide con tu búsqueda',
    empty: 'Aún no hay duelistas. ¡Agrega uno para empezar!',
    notFound: 'Duelista no encontrado',
    back: 'Volver a duelistas',
    totalPoints: 'puntos totales',
    decks: 'Mazos',
    tournamentHistory: 'Historial de torneos',
    pointsLog: 'Registro de puntos',
    deckCount: (n: number) => `${n} mazo${n !== 1 ? 's' : ''}`,
    addDeck: 'Agregar mazo',
    newDeck: 'Nuevo mazo',
    deckNamePlaceholder: 'Nombre del mazo *',
    archetypePlaceholder: 'Arquetipo (ej. Ojos Azules)',
    noDecks: 'Aún no hay mazos',
    main: 'Principal',
    extra: 'Extra',
    side: 'Side',
    deckSection: (type: string, count: number) => `Mazo ${type} (${count})`,
    cardNamePlaceholder: 'Nombre de la carta',
    noHistory: 'Sin historial de torneos aún',
    manualPoints: 'Ajuste manual de puntos',
    pointsPlaceholder: 'Puntos (ej. 3 o -3)',
    reasonPlaceholder: 'Motivo (opcional)',
    noTransactions: 'Sin movimientos de puntos aún',
    manualBonus: 'Bonificación manual',
    manualDeduction: 'Deducción manual',
    photoUrlPlaceholder: 'URL de la foto...',
  },

  tournaments: {
    title: 'Torneos',
    total: (n: number) => `${n} en total`,
    newTournament: 'Nuevo torneo',
    newTournamentForm: 'Nuevo torneo',
    namePlaceholder: 'Campeonato de primavera 2025',
    emptyAll: 'Aún no hay torneos.',
    emptyFilter: (status: string) => `No hay torneos ${status}.`,
    notFound: 'Torneo no encontrado',
    back: 'Volver a torneos',
    participants: (n: number) => `${n} participante${n !== 1 ? 's' : ''}`,
    start: 'Iniciar torneo',
    nextRound: 'Siguiente ronda',
    end: 'Finalizar torneo',
    needParticipants: 'Agrega al menos 2 participantes para iniciar el torneo.',
    addParticipant: 'Agregar participante',
    allPlayersJoined: 'Todos los duelistas ya participan.',
    selectDuelist: 'Selecciona un duelista...',
    noDeckSelected: 'Sin mazo seleccionado',
    noParticipants: 'Aún no hay participantes',
    noMatches: 'Aún no hay duelos. Inicia el torneo para generar la Ronda 1.',
    roundTitle: (n: number | string) => `Ronda ${n}`,
    roundProgress: (done: number, total: number) => `${done}/${total} completados`,
    recordMatch: 'Registrar',
    recordDuelsHint: 'Registrar duelos (primero en 2 victorias)',
    selectMatchResult: 'Seleccionar resultado del duelo',
    duel: (n: number) => `Duelo ${n}`,
    sideAWins: 'Gana lado A',
    sideBWins: 'Gana lado B',
    byePoints: 'Pase automático - Ronda',
    competitionMode: {
      rounds: 'Por rondas',
      elimination: 'Eliminación directa',
    } as Record<string, string>,
    correctResult: 'Corregir',
    correctingResult: 'Corregir resultado',
    correctingHint: 'El resultado anterior se revertirá al guardar.',
    deleteTournament: 'Eliminar torneo',
    deleteTournamentTitle: 'Eliminar torneo',
    deleteTournamentWarning:
      'Se borrarán todos los duelos, participantes y movimientos de puntos de este torneo. Los puntos globales de los duelistas se actualizarán.',
    deleteTournamentConfirm: 'Eliminar definitivamente',
    deleting: 'Eliminando...',
  },

  rankings: {
    title: 'Clasificación de duelistas',
    count: (n: number) => `${n} duelistas`,
    noDuelists: 'No se encontraron duelistas',
  },

  tournamentStatus: {
    pending: 'Pendiente',
    active: 'En curso',
    completed: 'Finalizado',
  } as Record<string, string>,

  tournamentFormat: {
    '1v1': '1v1 — Duelo simple',
    'best-of-3': 'Al mejor de 3',
    '2v2': '2v2 — Equipos',
  } as Record<TournamentFormat, string>,

  tournamentFormatShort: {
    '1v1': '1v1',
    'best-of-3': 'Al mejor de 3',
    '2v2': '2v2',
  } as Record<TournamentFormat, string>,

  tournamentFilter: {
    all: 'Todos',
    pending: 'Pendientes',
    active: 'En curso',
    completed: 'Finalizados',
  } as Record<string, string>,

  tournamentTab: {
    participants: 'Participantes',
    matches: 'Duelos',
    bracket: 'Bracket',
    standings: 'Tabla',
  } as Record<string, string>,

  pointReason: {
    win: (round: number) => `Victoria — Ronda ${round}`,
    loss: (round: number) => `Derrota — Ronda ${round}`,
    tie: (round: number) => `Empate — Ronda ${round}`,
  },
} as const;

export function tournamentStatusLabel(status: string): string {
  return t.tournamentStatus[status] ?? status;
}

export function tournamentFormatLabel(format: string): string {
  return t.tournamentFormat[format as TournamentFormat] ?? format;
}
