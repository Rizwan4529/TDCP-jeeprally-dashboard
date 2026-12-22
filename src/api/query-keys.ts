export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    sessionUser: () => [...queryKeys.auth.all, "session-user"] as const,
  },
  categories: {
    all: ["categories"] as const,
    list: () => [...queryKeys.categories.all, "list"] as const,
  },
  teamMembers: {
    all: ["team-members"] as const,
    list: () => [...queryKeys.teamMembers.all, "list"] as const,
    detail: (id: string) => [...queryKeys.teamMembers.all, "detail", id] as const,
  },
  teams: {
    all: ["teams"] as const,
    myTeams: () => [...queryKeys.teams.all, "my-teams"] as const,
    /** @deprecated use myTeams */
    myTeam: () => [...queryKeys.teams.all, "my-teams"] as const,
  },
  teamInvites: {
    all: ["team-invites"] as const,
    mine: () => [...queryKeys.teamInvites.all, "mine"] as const,
  },
  vehicles: {
    all: ["vehicles"] as const,
    myVehicles: () => [...queryKeys.vehicles.all, "my-vehicles"] as const,
  },
  rally: {
    all: ["rally"] as const,
    active: () => [...queryKeys.rally.all, "active"] as const,
    events: (params: unknown) => [...queryKeys.rally.all, "events", params] as const,
    pricing: (eventId: string) =>
      [...queryKeys.rally.all, "pricing", eventId] as const,
    gratisCheck: (eventId: string, idType: string, idNumber: string) =>
      [...queryKeys.rally.all, "gratis-check", eventId, idType, idNumber] as const,
    registrations: (eventId: string) =>
      [...queryKeys.rally.all, "registrations", eventId] as const,
    registration: (registrationId: string) =>
      [...queryKeys.rally.all, "registration", registrationId] as const,
  },
  registrations: {
    all: ["registrations"] as const,
    my: () => [...queryKeys.registrations.all, "my"] as const,
  },
  dashboard: {
    all: ["dashboard"] as const,
    me: () => [...queryKeys.dashboard.all, "me"] as const,
    participationChart: () =>
      [...queryKeys.dashboard.all, "participation-chart"] as const,
  },
  otherRaces: {
    all: ["other-races"] as const,
    list: () => [...queryKeys.otherRaces.all, "list"] as const,
    detail: (id: string) => [...queryKeys.otherRaces.all, "detail", id] as const,
  },
} as const
