"use client"; 

import React, { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { RealtimeChannel, User } from "@supabase/supabase-js";

type Side = "offense" | "defense";
type BallSpot = "leftHash" | "middle" | "rightHash";
type RouteType =
  | "Go"
  | "Slant"
  | "Out"
  | "In"
  | "Post"
  | "Corner"
  | "Curl"
  | "Comeback";
type DefensePreset =
  | "4-3 Over"
  | "4-3 Under"
  | "3-4 Base"
  | "4-2-5"
  | "3-3 Stack"
  | "Goal Line"
  | "Bear"
  | "3-5"
  | "Nickel"
  | "Dime";
type DrawLineStyle = "solid" | "dotted" | "block";
type DrawLineMode = "curve" | "straight";
type Technique =
  | "0"
  | "1"
  | "2i"
  | "2"
  | "3"
  | "4i"
  | "4"
  | "5"
  | "6i"
  | "6"
  | "7"
  | "9";
type PanelTab = "player" | "routes" | "formations" | "defense" | "plays";

type FieldPoint = { x: number; y: number };

type Player = {
  id: string;
  position: string;
  side: Side;
  x: number;
  yardsFromGoal: number;
  onLOS?: boolean;
  color?: string;
};

type RouteModel = {
  playerId: string;
  routeType: RouteType;
  breakDepth: number;
  finishDepth: number;
  color?: string;
};

type DrawLine = {
  id: string;
  style: DrawLineStyle;
  mode?: DrawLineMode;
  points: FieldPoint[];
  // When a drawing starts on/near a player, it stays tied to that player's color.
  playerId?: string;
  // Display-space anchor point captured when the drawing starts.
  // The saved points stay unchanged, and rendering shifts the drawing by the
  // player movement delta so the drawing follows the player.
  anchorStart?: FieldPoint;
  color?: string;
};

type LineEditDrag = {
  lineId: string;
  startPointer: FieldPoint;
  originalPoints: FieldPoint[];
  renderedPoints: FieldPoint[];
  grabIndex: number;
};

type CustomOffensePreset = {
  id: string;
  name: string;
  players: Player[];
  middlePlayers?: Player[];
  ballSpot?: BallSpot;
  isMain?: boolean;
  isSystem?: boolean;
};

type SavedPlay = {
  id: string;
  name: string;
  playbookId?: string;
  formationId?: string;
  ballSpot?: BallSpot;
  middleOffensePlayers?: Player[];
  folderId?: string;
  ownerId?: string;
  ownerName?: string;
  teamCode?: string;
  shareScope?: "private" | "team" | "shared";
  sharedWithEmails?: string[];
  offensePlayers: Player[];
  defensePlayers: Player[];
  routes: RouteModel[];
  drawnLines: DrawLine[];
  preloadOnOpen?: boolean;
};

type PlayFolder = {
  id: string;
  name: string;
  parentFolderId?: string;
  ownerId?: string;
  ownerName?: string;
  teamCode?: string;
  shareScope: "private" | "team" | "shared";
  sharedWithEmails: string[];
  createdAt: string;
};

type FolderPermission = "viewer" | "editor" | "owner";


type SupabasePlayFolderRow = {
  id: string;
  name: string;
  parent_folder_id: string | null;
  owner_id: string | null;
  owner_name: string | null;
  team_code: string | null;
  share_scope: "private" | "team" | "shared" | null;
  shared_with_emails: string[] | null;
  created_at: string | null;
};

type SupabaseLibraryPlayRow = {
  id: string;
  name: string;
  folder_id: string | null;
  owner_id: string | null;
  owner_name: string | null;
  team_code: string | null;
  share_scope: "private" | "team" | "shared" | null;
  shared_with_emails: string[] | null;
  play_data: SavedPlay | null;
};

type Playbook = {
  id: string;
  name: string;
  formationIds: string[];
  formationConcepts?: Record<string, string[]>;
};

type ConceptAssignment = {
  playerLabel: string;
  type: "route" | "run" | "block" | "draw";
  routeType?: RouteType;
  breakDepth?: number;
  finishDepth?: number;
  lineStyle?: DrawLineStyle;
  relativePoints?: FieldPoint[];
};

type PlayConcept = {
  id: string;
  name: string;
  assignments: ConceptAssignment[];
};

type GamePlan = {
  id: string;
  name: string;
  playIds: string[];
};

type DefensivePackage = {
  id: string;
  name: string;
  front: DefensePreset;
  coverage?: DefensiveCoveragePreset;
  pressure?: DefensivePressurePreset;
  defensePlayers: Player[];
  drawnLines: DrawLine[];
  manAssignments?: Record<string, string>;
  zoneAssignments?: CustomZoneAssignment[];
};

type ZoneCoverageBubble = {
  id: string;
  label: string;
  owner: string;
  ownerId?: string;
  x: number;
  yardsFromGoal: number;
  width: number;
  height: number;
};

type CustomZoneAssignment = {
  id: string;
  defenderId: string;
  x: number;
  y: number;
  radius: number;
};

type SelectedFieldItem =
  | { type: "drawnLine"; id: string }
  | { type: "route"; id: string }
  | { type: "zone"; id: string }
  | { type: "man"; id: string }
  | null;

type UndoSnapshot = {
  drawnLines: DrawLine[];
  routes: RouteModel[];
  zoneAssignments: CustomZoneAssignment[];
  manAssignments: Record<string, string>;
};

type PersistedBoardState = {
  offensePlayers: Player[];
  defensePlayers: Player[];
  drawnLines: DrawLine[];
  routes: RouteModel[];
  zoneAssignments: CustomZoneAssignment[];
  manAssignments: Record<string, string>;
  ballSpot: BallSpot;
  selectedSide: Side;
};

type TeamBranding = {
  schoolName: string;
  mascot: string;
  primaryColor: string;
  secondaryColor: string;
  endzoneTextColor: string;
};

type FieldTemplate = "highschool" | "college" | "nfl";
type FootballTeamSize = "11man" | "9man" | "8man" | "6man";
type CoachFocus = "offense" | "defense" | "specialTeams";
type NineManFieldLength = "80" | "100";
type SpecialTeamsPreset =
  | "FG"
  | "FG Block"
  | "Punt"
  | "Punt Return"
  | "Kickoff"
  | "Kickoff Return";
type DefensiveCoveragePreset =
  | "Cover 0"
  | "Cover 1"
  | "Cover 2"
  | "Cover 3"
  | "Cover 3 Match"
  | "Cover 4"
  | "Quarters Match"
  | "Palms"
  | "Rip/Liz Match"
  | "Man Free";
type DefensivePressurePreset =
  | "None"
  | "Mike A"
  | "Sam Edge"
  | "Will Edge"
  | "Double A"
  | "Nickel Cat"
  | "Fire Zone";

type FieldHashPreset = {
  label: string;
  left: number;
  right: number;
  description: string;
};

const DEFAULT_TEAM_BRANDING: TeamBranding = {
  schoolName: "",
  mascot: "COACHBOARD",
  primaryColor: "#166534",
  secondaryColor: "#15803d",
  endzoneTextColor: "#ffffff",
};

const FIELD_VISIBLE_YARDS = 60;
const END_ZONE_YARDS = 10;
const PLAYABLE_YARDS = 50;
const LOS_YARDS = 30;
const OFFENSE_LOS_OFFSET_YARDS = 0;
const OFFENSE_ON_LOS_YARDS = LOS_YARDS;

const OFFENSE_SIZE = 22;
const DEFENSE_SIZE = 18;
const DEFAULT_FIELD_TEMPLATE: FieldTemplate = "highschool";
const DEFAULT_FOOTBALL_TEAM_SIZE: FootballTeamSize = "11man";
const DEFAULT_COACH_FOCUS: CoachFocus = "offense";

const COACH_FOCUS_OPTIONS: Record<
  CoachFocus,
  { label: string; description: string }
> = {
  offense: {
    label: "Offense Focus",
    description:
      "Starts CoachBoard on offensive players, routes, formations, and offensive play creation.",
  },
  defense: {
    label: "Defense Focus",
    description:
      "Starts CoachBoard on defensive players, fronts, techniques, coverage drawings, and defensive play planning.",
  },
  specialTeams: {
    label: "Special Teams",
    description:
      "Opens special teams with a second setup selector for field goal, punt, kickoff, and return units.",
  },
};

const FOOTBALL_TEAM_SIZE_OPTIONS: Record<
  FootballTeamSize,
  { label: string; description: string }
> = {
  "11man": {
    label: "11-Man",
    description:
      "Full 11-player football with CoachBoard system offensive and defensive presets.",
  },
  "9man": {
    label: "9-Man",
    description:
      "Nine-player football. Offense uses two guards and a center. System formation presets are hidden.",
  },
  "8man": {
    label: "8-Man",
    description:
      "Eight-player football. Offense uses two guards and a center. System formation presets are hidden.",
  },
  "6man": {
    label: "6-Man",
    description:
      "Six-player football. Offense uses a center as the required lineman. System formation presets are hidden.",
  },
};

const DEFENSIVE_FRONTS_11: DefensePreset[] = [
  "4-3 Over",
  "4-3 Under",
  "3-4 Base",
  "4-2-5",
  "3-3 Stack",
  "Goal Line",
  "Bear",
  "3-5",
  "Nickel",
  "Dime",
];
const DEFENSIVE_COVERAGES: DefensiveCoveragePreset[] = [];
const DEFENSIVE_PRESSURES: DefensivePressurePreset[] = [];
const DEFENSIVE_PACKAGE_LINE_PREFIX = "defpkg-";

const SPECIAL_TEAMS_PRESETS: SpecialTeamsPreset[] = [
  "FG",
  "FG Block",
  "Punt",
  "Punt Return",
  "Kickoff",
  "Kickoff Return",
];

const FIELD_HASH_PRESETS: Record<FieldTemplate, FieldHashPreset> = {
  highschool: {
    label: "High School",
    left: 33.3,
    right: 66.7,
    description: "Wider hashes for NFHS-style high school spacing.",
  },
  college: {
    label: "College",
    left: 40,
    right: 60,
    description: "Medium hash spacing for NCAA-style boards.",
  },
  nfl: {
    label: "NFL",
    left: 45,
    right: 55,
    description: "Tighter hashes for pro-style boards.",
  },
};

// Legacy saved formations use x=54 as their middle-ball reference. Keep
// that storage reference so existing saves and hash offsets remain compatible.
const MIDDLE_BALL_X = 54;
const TRUE_MIDDLE_BALL_X = 50;

// Translate the central portion of the field by four percentage points.
// Taper the translation toward the yard numbers so sideline receivers and
// drawings stay within the field. The inverse keeps pointer input exact.
function middleBoardDisplayX(x: number): number {
  const offset = MIDDLE_BALL_X - TRUE_MIDDLE_BALL_X;
  if (x <= 14 || x >= 86) return x;
  if (x < 34) return x - offset * ((x - 14) / 20);
  if (x <= 70) return x - offset;
  return x - offset * ((86 - x) / 16);
}

function middleBoardStoredX(x: number): number {
  const offset = MIDDLE_BALL_X - TRUE_MIDDLE_BALL_X;
  if (x <= 14 || x >= 86) return x;
  if (x < 34 - offset) return 14 + (x - 14) / (1 - offset / 20);
  if (x <= 70 - offset) return x + offset;
  return 86 - (86 - x) / (1 + offset / 16);
}
const LEFT_NUMBER_X = 14;
const RIGHT_NUMBER_X = 86;
const LEFT_BOUNDARY_RECEIVER_X = LEFT_NUMBER_X / 2;
const RIGHT_BOUNDARY_RECEIVER_X = (100 + RIGHT_NUMBER_X) / 2;

function ballXForSpot(spot: BallSpot, hash: FieldHashPreset) {
  if (spot === "leftHash") return hash.left;
  if (spot === "rightHash") return hash.right;
  return MIDDLE_BALL_X;
}

function boundaryReceiverId(players: Player[], spot: BallSpot) {
  if (spot === "middle") return "";

  const receiverCandidates = players.filter((player) =>
    ["x", "y", "z", "h"].includes(player.id.toLowerCase()),
  );

  if (receiverCandidates.length === 0) return "";

  return receiverCandidates.reduce((best, player) => {
    if (spot === "leftHash") {
      return player.x < best.x ? player : best;
    }
    return player.x > best.x ? player : best;
  }, receiverCandidates[0]).id;
}

function positionOffenseForBallSpot(
  middlePlayers: Player[],
  spot: BallSpot,
  hash: FieldHashPreset,
) {
  if (spot === "middle") {
    return middlePlayers.map((player) => ({ ...player }));
  }

  const delta = ballXForSpot(spot, hash) - MIDDLE_BALL_X;
  const boundaryId = boundaryReceiverId(middlePlayers, spot);

  return middlePlayers.map((player) => {
    let nextX = Math.max(4, Math.min(96, player.x + delta));

    if (player.id === boundaryId) {
      nextX =
        spot === "leftHash"
          ? LEFT_BOUNDARY_RECEIVER_X
          : RIGHT_BOUNDARY_RECEIVER_X;
    }

    return { ...player, x: nextX };
  });
}

function deriveMiddleAlignment(
  displayedPlayers: Player[],
  currentSpot: BallSpot,
  hash: FieldHashPreset,
  previousMiddlePlayers?: Player[],
) {
  if (currentSpot === "middle") {
    return displayedPlayers.map((player) => ({ ...player }));
  }

  const delta = ballXForSpot(currentSpot, hash) - MIDDLE_BALL_X;
  const previousMiddleById = new Map(
    (previousMiddlePlayers ?? []).map((player) => [player.id, player]),
  );
  const boundaryId = boundaryReceiverId(
    previousMiddlePlayers?.length ? previousMiddlePlayers : displayedPlayers,
    currentSpot,
  );

  return displayedPlayers.map((player) => {
    // The boundary WR is intentionally snapped to halfway between the
    // sideline and the numbers. Preserve its middle-field base spacing.
    if (player.id === boundaryId && previousMiddleById.has(player.id)) {
      const previous = previousMiddleById.get(player.id)!;
      return {
        ...player,
        x: previous.x,
      };
    }

    return {
      ...player,
      x: Math.max(4, Math.min(96, player.x - delta)),
    };
  });
}

const OL_IDS = ["lt", "lg", "g1", "c", "g2", "rg", "rt"];
const OL_SPACING = [46, 50, 54, 58, 62];

// Offense alignment rules
const REQUIRED_OFFENSE_ON_LOS = 7;
const MAX_OFFENSE_BACKFIELD = 4;
const LOS_SNAP_TOLERANCE_YARDS = 1.5;
const BACKFIELD_MIN_DEPTH = 1.75;
const OFFENSE_CAN_ALIGN_ON_LOS = [
  "lt",
  "lg",
  "g1",
  "c",
  "g2",
  "rg",
  "rt",
  "x",
  "y",
  "z",
  "h",
  "hb",
];
const OFFENSE_ALWAYS_ON_LOS = ["lt", "lg", "g1", "c", "g2", "rg", "rt"];

function offenseCanBeOnLOS(player: Player) {
  return OFFENSE_CAN_ALIGN_ON_LOS.includes(player.id);
}

function positionDefenseForBallSpot(
  middlePlayers: Player[],
  spot: BallSpot,
  hash: FieldHashPreset,
) {
  const delta = ballXForSpot(spot, hash) - MIDDLE_BALL_X;

  return middlePlayers.map((player) => ({
    ...player,
    x: Math.max(4, Math.min(96, player.x + delta)),
  }));
}

function deriveMiddleDefenseAlignment(
  displayedPlayers: Player[],
  currentSpot: BallSpot,
  hash: FieldHashPreset,
) {
  const delta = ballXForSpot(currentSpot, hash) - MIDDLE_BALL_X;

  return displayedPlayers.map((player) => ({
    ...player,
    x: Math.max(4, Math.min(96, player.x - delta)),
  }));
}


function offenseMustBeOnLOS(player: Player) {
  return OFFENSE_ALWAYS_ON_LOS.includes(player.id);
}

const TECHNIQUE_SPOTS: Record<"left" | "right", Record<Technique, number>> = {
  left: {
    "0": 54,
    "1": 52.5,
    "2i": 51,
    "2": 50,
    "3": 48.5,
    "4i": 47,
    "4": 46,
    "5": 44,
    "6i": 43,
    "6": 42,
    "7": 40,
    "9": 36,
  },
  right: {
    "0": 54,
    "1": 55.5,
    "2i": 57,
    "2": 58,
    "3": 60,
    "4i": 61,
    "4": 62,
    "5": 64,
    "6i": 65,
    "6": 66,
    "7": 68,
    "9": 72,
  },
};

const offenseSeed: Player[] = [
  {
    id: "x",
    position: "X",
    side: "offense",
    x: 14,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "y",
    position: "Y",
    side: "offense",
    x: 36,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "z",
    position: "Z",
    side: "offense",
    x: 86,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "lt",
    position: "LT",
    side: "offense",
    x: 46,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "lg",
    position: "LG",
    side: "offense",
    x: 50,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "c",
    position: "C",
    side: "offense",
    x: 54,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "rg",
    position: "RG",
    side: "offense",
    x: 58,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "rt",
    position: "RT",
    side: "offense",
    x: 62,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "h",
    position: "H",
    side: "offense",
    x: 72,
    yardsFromGoal: LOS_YARDS + 2,
  },
  {
    id: "qb",
    position: "QB",
    side: "offense",
    x: 54,
    yardsFromGoal: LOS_YARDS + 4,
  },
  {
    id: "hb",
    position: "HB",
    side: "offense",
    x: 54,
    yardsFromGoal: LOS_YARDS + 8,
  },
];

const defenseSeed: Player[] = [
  {
    id: "d1",
    position: "CB",
    side: "defense",
    x: 10,
    yardsFromGoal: LOS_YARDS - 7,
  },
  {
    id: "d2",
    position: "FS",
    side: "defense",
    x: 50,
    yardsFromGoal: LOS_YARDS - 12,
  },
  {
    id: "d3",
    position: "SS",
    side: "defense",
    x: 74,
    yardsFromGoal: LOS_YARDS - 8,
  },
  {
    id: "d4",
    position: "CB",
    side: "defense",
    x: 90,
    yardsFromGoal: LOS_YARDS - 7,
  },
  {
    id: "d5",
    position: "S",
    side: "defense",
    x: 34,
    yardsFromGoal: LOS_YARDS - 4.5,
  },
  {
    id: "d6",
    position: "M",
    side: "defense",
    x: 54,
    yardsFromGoal: LOS_YARDS - 4.5,
  },
  {
    id: "d7",
    position: "W",
    side: "defense",
    x: 70,
    yardsFromGoal: LOS_YARDS - 4.5,
  },
  {
    id: "d8",
    position: "DE",
    side: "defense",
    x: 45,
    yardsFromGoal: LOS_YARDS - 1,
    onLOS: true,
  },
  {
    id: "d9",
    position: "DT",
    side: "defense",
    x: 50,
    yardsFromGoal: LOS_YARDS - 1,
    onLOS: true,
  },
  {
    id: "d10",
    position: "DT",
    side: "defense",
    x: 58,
    yardsFromGoal: LOS_YARDS - 1,
    onLOS: true,
  },
  {
    id: "d11",
    position: "DE",
    side: "defense",
    x: 63,
    yardsFromGoal: LOS_YARDS - 1,
    onLOS: true,
  },
];

const offenseSeed9Man: Player[] = [
  {
    id: "x",
    position: "X",
    side: "offense",
    x: 14,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "y",
    position: "Y",
    side: "offense",
    x: 34,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "g1",
    position: "LG",
    side: "offense",
    x: 48,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "c",
    position: "C",
    side: "offense",
    x: 54,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "g2",
    position: "RG",
    side: "offense",
    x: 60,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "z",
    position: "Z",
    side: "offense",
    x: 86,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "h",
    position: "H",
    side: "offense",
    x: 72,
    yardsFromGoal: LOS_YARDS + 2,
  },
  {
    id: "qb",
    position: "QB",
    side: "offense",
    x: 54,
    yardsFromGoal: LOS_YARDS + 4,
  },
  {
    id: "hb",
    position: "HB",
    side: "offense",
    x: 54,
    yardsFromGoal: LOS_YARDS + 8,
  },
];

const defenseSeed9Man: Player[] = [
  {
    id: "d1",
    position: "CB",
    side: "defense",
    x: 12,
    yardsFromGoal: LOS_YARDS - 7,
  },
  {
    id: "d2",
    position: "FS",
    side: "defense",
    x: 50,
    yardsFromGoal: LOS_YARDS - 11,
  },
  {
    id: "d3",
    position: "CB",
    side: "defense",
    x: 88,
    yardsFromGoal: LOS_YARDS - 7,
  },
  {
    id: "d4",
    position: "OLB",
    side: "defense",
    x: 36,
    yardsFromGoal: LOS_YARDS - 4.5,
  },
  {
    id: "d5",
    position: "M",
    side: "defense",
    x: 54,
    yardsFromGoal: LOS_YARDS - 4.5,
  },
  {
    id: "d6",
    position: "OLB",
    side: "defense",
    x: 72,
    yardsFromGoal: LOS_YARDS - 4.5,
  },
  {
    id: "d7",
    position: "DE",
    side: "defense",
    x: 47,
    yardsFromGoal: LOS_YARDS - 1,
    onLOS: true,
  },
  {
    id: "d8",
    position: "N",
    side: "defense",
    x: 54,
    yardsFromGoal: LOS_YARDS - 1,
    onLOS: true,
  },
  {
    id: "d9",
    position: "DE",
    side: "defense",
    x: 61,
    yardsFromGoal: LOS_YARDS - 1,
    onLOS: true,
  },
];

const offenseSeed8Man: Player[] = [
  {
    id: "x",
    position: "X",
    side: "offense",
    x: 14,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "y",
    position: "Y",
    side: "offense",
    x: 36,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "g1",
    position: "LG",
    side: "offense",
    x: 48,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "c",
    position: "C",
    side: "offense",
    x: 54,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "g2",
    position: "RG",
    side: "offense",
    x: 60,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "z",
    position: "Z",
    side: "offense",
    x: 86,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "qb",
    position: "QB",
    side: "offense",
    x: 54,
    yardsFromGoal: LOS_YARDS + 4,
  },
  {
    id: "hb",
    position: "HB",
    side: "offense",
    x: 54,
    yardsFromGoal: LOS_YARDS + 8,
  },
];

const defenseSeed8Man: Player[] = [
  {
    id: "d1",
    position: "CB",
    side: "defense",
    x: 12,
    yardsFromGoal: LOS_YARDS - 7,
  },
  {
    id: "d2",
    position: "FS",
    side: "defense",
    x: 50,
    yardsFromGoal: LOS_YARDS - 11,
  },
  {
    id: "d3",
    position: "CB",
    side: "defense",
    x: 88,
    yardsFromGoal: LOS_YARDS - 7,
  },
  {
    id: "d4",
    position: "LB",
    side: "defense",
    x: 42,
    yardsFromGoal: LOS_YARDS - 4.5,
  },
  {
    id: "d5",
    position: "LB",
    side: "defense",
    x: 66,
    yardsFromGoal: LOS_YARDS - 4.5,
  },
  {
    id: "d6",
    position: "DE",
    side: "defense",
    x: 47,
    yardsFromGoal: LOS_YARDS - 1,
    onLOS: true,
  },
  {
    id: "d7",
    position: "N",
    side: "defense",
    x: 54,
    yardsFromGoal: LOS_YARDS - 1,
    onLOS: true,
  },
  {
    id: "d8",
    position: "DE",
    side: "defense",
    x: 61,
    yardsFromGoal: LOS_YARDS - 1,
    onLOS: true,
  },
];

const offenseSeed6Man: Player[] = [
  {
    id: "x",
    position: "X",
    side: "offense",
    x: 16,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "c",
    position: "C",
    side: "offense",
    x: 54,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "z",
    position: "Z",
    side: "offense",
    x: 84,
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  },
  {
    id: "qb",
    position: "QB",
    side: "offense",
    x: 54,
    yardsFromGoal: LOS_YARDS + 4,
  },
  {
    id: "h",
    position: "H",
    side: "offense",
    x: 38,
    yardsFromGoal: LOS_YARDS + 6,
  },
  {
    id: "hb",
    position: "HB",
    side: "offense",
    x: 70,
    yardsFromGoal: LOS_YARDS + 6,
  },
];

const defenseSeed6Man: Player[] = [
  {
    id: "d1",
    position: "CB",
    side: "defense",
    x: 16,
    yardsFromGoal: LOS_YARDS - 7,
  },
  {
    id: "d2",
    position: "S",
    side: "defense",
    x: 54,
    yardsFromGoal: LOS_YARDS - 10,
  },
  {
    id: "d3",
    position: "CB",
    side: "defense",
    x: 84,
    yardsFromGoal: LOS_YARDS - 7,
  },
  {
    id: "d4",
    position: "LB",
    side: "defense",
    x: 54,
    yardsFromGoal: LOS_YARDS - 4.5,
  },
  {
    id: "d5",
    position: "DL",
    side: "defense",
    x: 49,
    yardsFromGoal: LOS_YARDS - 1,
    onLOS: true,
  },
  {
    id: "d6",
    position: "DL",
    side: "defense",
    x: 59,
    yardsFromGoal: LOS_YARDS - 1,
    onLOS: true,
  },
];

function getDefaultOffensePlayers(teamSize: FootballTeamSize) {
  if (teamSize === "9man") return autoSpaceOffensiveLine(offenseSeed9Man);
  if (teamSize === "8man") return autoSpaceOffensiveLine(offenseSeed8Man);
  if (teamSize === "6man") return autoSpaceOffensiveLine(offenseSeed6Man);
  return autoSpaceOffensiveLine(offenseSeed);
}

function getDefaultDefensePlayers(teamSize: FootballTeamSize) {
  if (teamSize === "9man") return defenseSeed9Man.map((p) => ({ ...p }));
  if (teamSize === "8man") return defenseSeed8Man.map((p) => ({ ...p }));
  if (teamSize === "6man") return defenseSeed6Man.map((p) => ({ ...p }));
  return defenseSeed.map((p) => ({ ...p }));
}

function fieldYFromYards(yardsFromGoal: number) {
  const endZonePct = (END_ZONE_YARDS / FIELD_VISIBLE_YARDS) * 100;
  const playablePct = (PLAYABLE_YARDS / FIELD_VISIBLE_YARDS) * 100;
  return endZonePct + (yardsFromGoal / PLAYABLE_YARDS) * playablePct;
}

function yardsFromPercentY(percentY: number) {
  const endZonePct = (END_ZONE_YARDS / FIELD_VISIBLE_YARDS) * 100;
  const playablePct = (PLAYABLE_YARDS / FIELD_VISIBLE_YARDS) * 100;
  const playableY = Math.max(
    endZonePct,
    Math.min(endZonePct + playablePct, percentY),
  );
  return ((playableY - endZonePct) / playablePct) * PLAYABLE_YARDS;
}

const FULL_FIELD_PLAYABLE_YARDS = 100;
const FULL_FIELD_VISIBLE_YARDS = 120;
const FULL_FIELD_END_ZONE_YARDS = 10;

function fullFieldYFromYards(yards: number) {
  const endZonePct =
    (FULL_FIELD_END_ZONE_YARDS / FULL_FIELD_VISIBLE_YARDS) * 100;
  const playablePct =
    (FULL_FIELD_PLAYABLE_YARDS / FULL_FIELD_VISIBLE_YARDS) * 100;
  const safe = Math.max(0, Math.min(100, yards));
  return endZonePct + (safe / 100) * playablePct;
}

function fullFieldYardsFromPercentY(percentY: number) {
  const endZonePct =
    (FULL_FIELD_END_ZONE_YARDS / FULL_FIELD_VISIBLE_YARDS) * 100;
  const playablePct =
    (FULL_FIELD_PLAYABLE_YARDS / FULL_FIELD_VISIBLE_YARDS) * 100;
  const playableY = Math.max(
    endZonePct,
    Math.min(endZonePct + playablePct, percentY),
  );
  return ((playableY - endZonePct) / playablePct) * 100;
}

function kickoffRuleForTemplate(template: FieldTemplate) {
  if (template === "highschool") {
    return {
      label: "NFHS",
      kickSpot: 60,
      kickSpotLabel: "K 40",
      coverageLine: 62,
      receiveLine: 50,
      dynamic: false,
      setupStart: 0,
      setupEnd: 0,
      landingEnd: 0,
    };
  }

  if (template === "college") {
    return {
      label: "NCAA",
      kickSpot: 65,
      kickSpotLabel: "K 35",
      coverageLine: 68,
      receiveLine: 55,
      dynamic: false,
      setupStart: 0,
      setupEnd: 0,
      landingEnd: 0,
    };
  }

  return {
    label: "NFL",
    kickSpot: 65,
    kickSpotLabel: "K 35",
    coverageLine: 40,
    receiveLine: 35,
    dynamic: true,
    setupStart: 30,
    setupEnd: 35,
    landingEnd: 20,
  };
}

function autoSpaceOffensiveLine(players: Player[]) {
  const LINE_SPACING_GAP = 4;
  const NEAR_OL_DISTANCE = 8;
  const ATTACHED_ELIGIBLE_IDS = ["x", "y", "z", "h", "hb"];

  const coreOL = players.filter((p) => OL_IDS.includes(p.id));
  if (coreOL.length === 0) return players;

  const minOLX = Math.min(...coreOL.map((p) => p.x));
  const maxOLX = Math.max(...coreOL.map((p) => p.x));

  const lineGroup = players
    .filter((p) => {
      const isCoreOL = OL_IDS.includes(p.id);
      const isAttachedEligible = ATTACHED_ELIGIBLE_IDS.includes(p.id);
      const isNearLineDepth =
        p.onLOS || Math.abs(p.yardsFromGoal - OFFENSE_ON_LOS_YARDS) <= 1.25;
      const isNearOLWidth =
        p.x >= minOLX - NEAR_OL_DISTANCE && p.x <= maxOLX + NEAR_OL_DISTANCE;

      return (
        isCoreOL || (isAttachedEligible && isNearLineDepth && isNearOLWidth)
      );
    })
    .sort((a, b) => a.x - b.x);

  if (lineGroup.length === 0) return players;

  const currentCenter =
    lineGroup.reduce((sum, p) => sum + p.x, 0) / lineGroup.length;
  const middleIndex = (lineGroup.length - 1) / 2;

  const spacedGroup = lineGroup.map((p, index) => ({
    ...p,
    x: Math.max(
      4,
      Math.min(96, currentCenter + (index - middleIndex) * LINE_SPACING_GAP),
    ),
    yardsFromGoal: OFFENSE_ON_LOS_YARDS,
    onLOS: true,
  }));

  return players.map((p) => {
    const updated = spacedGroup.find((item) => item.id === p.id);
    return updated ?? p;
  });
}

function normalizeOffenseOnLOS(players: Player[]) {
  return players.map((p) => {
    // Keep unbalanced/custom line spacing exactly where the coach saved it.
    // This only normalizes depth for players marked as being on the LOS.
    return p.side === "offense" && p.onLOS
      ? { ...p, yardsFromGoal: OFFENSE_ON_LOS_YARDS }
      : p;
  });
}

function techniqueSideFromX(x: number): "left" | "right" {
  return x < 54 ? "left" : "right";
}

function getTechniqueX(tech: Technique, currentX: number) {
  if (tech === "0") return TECHNIQUE_SPOTS.left["0"];
  return TECHNIQUE_SPOTS[techniqueSideFromX(currentX)][tech];
}

function makeDefaultOffensePresets(
  teamSize: FootballTeamSize = DEFAULT_FOOTBALL_TEAM_SIZE,
): CustomOffensePreset[] {
  if (teamSize !== "11man") return [];

  const base = autoSpaceOffensiveLine(offenseSeed);
  const makePreset = (
    id: string,
    name: string,
    changes: Partial<Record<string, [number, number, boolean?]>>,
    isMain = true,
  ): CustomOffensePreset => ({
    id,
    name,
    isMain,
    isSystem: true,
    ballSpot: "middle",
    middlePlayers: base.map((p) => ({ ...p })),
    players: base.map((p) => {
      const spot = changes[p.id];
      return spot
        ? {
            ...p,
            x: spot[0],
            yardsFromGoal: spot[2] ? OFFENSE_ON_LOS_YARDS : spot[1],
            onLOS: !!spot[2],
          }
        : p;
    }),
  });

  return [
    makePreset("default-2x2", "2x2", {
      x: [14, LOS_YARDS, true],
      y: [34, LOS_YARDS, true],
      h: [72, LOS_YARDS, true],
      z: [86, LOS_YARDS, true],
      qb: [54, LOS_YARDS + 4],
      hb: [54, LOS_YARDS + 8],
    }),
    makePreset("default-trips-r", "Trips R", {
      x: [14, LOS_YARDS, true],
      y: [64, LOS_YARDS, true],
      h: [74, LOS_YARDS + 2],
      z: [86, LOS_YARDS, true],
      qb: [54, LOS_YARDS + 4],
      hb: [54, LOS_YARDS + 8],
    }),
    makePreset("default-trips-l", "Trips L", {
      x: [14, LOS_YARDS, true],
      y: [26, LOS_YARDS + 2],
      h: [36, LOS_YARDS, true],
      z: [86, LOS_YARDS, true],
      qb: [54, LOS_YARDS + 4],
      hb: [54, LOS_YARDS + 8],
    }),
    makePreset("default-empty", "Empty", {
      x: [10, LOS_YARDS, true],
      y: [26, LOS_YARDS, true],
      h: [40, LOS_YARDS + 2],
      z: [90, LOS_YARDS, true],
      qb: [54, LOS_YARDS + 4],
      hb: [74, LOS_YARDS, true],
    }),
    makePreset("default-tight", "Tight", {
      x: [30, LOS_YARDS, true],
      y: [38, LOS_YARDS, true],
      h: [70, LOS_YARDS, true],
      z: [78, LOS_YARDS, true],
      qb: [54, LOS_YARDS + 4],
      hb: [54, LOS_YARDS + 8],
    }),
  ];
}

function getRoutePoints(
  player: Player,
  route: RouteModel,
  qbPoint?: FieldPoint,
) {
  // Routes start from the player's actual saved field location.
  // Fullscreen may resize icons, but it must never move spacing/alignments.
  const routeStartYards = player.yardsFromGoal;
  const start = { x: player.x, y: fieldYFromYards(routeStartYards) };
  const breakYards = Math.max(0, routeStartYards - route.breakDepth);
  const finishYards = Math.max(0, routeStartYards - route.finishDepth);
  const breakPoint = { x: player.x, y: fieldYFromYards(breakYards) };
  const towardMiddle = player.x > 50 ? -1 : 1;
  const towardOutside = player.x > 50 ? 1 : -1;
  let finishX = player.x;
  let finishY = fieldYFromYards(finishYards);

  switch (route.routeType) {
    case "Go":
      finishX = player.x;
      break;
    case "Slant":
      finishX = player.x + towardMiddle * 10;
      break;
    case "Out":
      finishX = player.x + towardOutside * 10;
      finishY = breakPoint.y;
      break;
    case "In":
      finishX = player.x + towardMiddle * 10;
      finishY = breakPoint.y;
      break;
    case "Post":
      finishX = player.x + towardMiddle * 10;
      break;
    case "Corner":
      finishX = player.x + towardOutside * 10;
      break;
    case "Curl": {
      const target = qbPoint ?? { x: 54, y: fieldYFromYards(LOS_YARDS + 4) };
      const dx = target.x - breakPoint.x;
      const dy = target.y - breakPoint.y;
      const dist = Math.max(0.001, Math.hypot(dx, dy));
      finishX = breakPoint.x + (dx / dist) * 4;
      finishY = breakPoint.y + (dy / dist) * 4;
      break;
    }
    case "Comeback":
      finishX = player.x + towardOutside * -6;
      break;
  }

  finishX = Math.max(5, Math.min(95, finishX));
  if (route.routeType === "Go")
    return { polyline: [start, { x: finishX, y: finishY }], breakPoint };
  return {
    polyline: [start, breakPoint, { x: finishX, y: finishY }],
    breakPoint,
  };
}

function routeArrow(polyline: FieldPoint[], size = 1.15) {
  const last = polyline[polyline.length - 1];
  const prev = polyline[polyline.length - 2] ?? last;
  const angle = Math.atan2(last.y - prev.y, last.x - prev.x);

  // Professional playbook arrowhead:
  // visible enough to read, but slim enough to avoid the oversized triangle look.
  const headLength = size;
  const headWidth = size * 0.48;
  const base = {
    x: last.x - headLength * Math.cos(angle),
    y: last.y - headLength * Math.sin(angle),
  };

  return {
    last,
    a: {
      x: base.x + headWidth * Math.sin(angle),
      y: base.y - headWidth * Math.cos(angle),
    },
    b: {
      x: base.x - headWidth * Math.sin(angle),
      y: base.y + headWidth * Math.cos(angle),
    },
  };
}

function drawLineArrow(points: FieldPoint[], size = 1.0) {
  return routeArrow(points, size);
}

function blockTCap(points: FieldPoint[], capSize = 1.1) {
  const last = points[points.length - 1];
  const prev = points[points.length - 2] ?? last;
  const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
  const perp = angle + Math.PI / 2;
  return {
    a: {
      x: last.x + capSize * Math.cos(perp),
      y: last.y + capSize * Math.sin(perp),
    },
    b: {
      x: last.x - capSize * Math.cos(perp),
      y: last.y - capSize * Math.sin(perp),
    },
  };
}

function arrowPolygonPoints(arrow: ReturnType<typeof routeArrow>) {
  return `${arrow.last.x},${arrow.last.y} ${arrow.a.x},${arrow.a.y} ${arrow.b.x},${arrow.b.y}`;
}

function distancePointToLine(
  point: FieldPoint,
  start: FieldPoint,
  end: FieldPoint,
) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;

  if (lengthSquared === 0)
    return Math.hypot(point.x - start.x, point.y - start.y);

  const t = Math.max(
    0,
    Math.min(
      1,
      ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared,
    ),
  );
  const projection = { x: start.x + t * dx, y: start.y + t * dy };
  return Math.hypot(point.x - projection.x, point.y - projection.y);
}

function turnAngleDegrees(a: FieldPoint, b: FieldPoint, c: FieldPoint) {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const len1 = Math.max(0.001, Math.hypot(v1x, v1y));
  const len2 = Math.max(0.001, Math.hypot(v2x, v2y));
  const cosine = Math.max(
    -1,
    Math.min(1, (v1x * v2x + v1y * v2y) / (len1 * len2)),
  );
  const insideAngle = Math.acos(cosine) * (180 / Math.PI);

  // 0 = almost straight through, 90 = out/in style break, 180 = reversal.
  return Math.abs(180 - insideAngle);
}

function averageTwoSegmentDeviation(points: FieldPoint[], corner: FieldPoint) {
  const start = points[0];
  const end = points[points.length - 1];
  let total = 0;

  points.forEach((point) => {
    const firstDistance = distancePointToLine(point, start, corner);
    const secondDistance = distancePointToLine(point, corner, end);
    total += Math.min(firstDistance, secondDistance);
  });

  return total / points.length;
}

function findSharpBreakPoint(points: FieldPoint[]) {
  if (points.length < 5) return null;

  const start = points[0];
  const end = points[points.length - 1];
  const totalLength = Math.max(
    0.001,
    Math.hypot(end.x - start.x, end.y - start.y),
  );
  let best: { point: FieldPoint; error: number; turn: number } | null = null;

  // Skip the very beginning/end so a tiny hook does not become a fake route break.
  for (let i = 2; i < points.length - 2; i++) {
    const point = points[i];
    const firstLength = Math.hypot(point.x - start.x, point.y - start.y);
    const secondLength = Math.hypot(end.x - point.x, end.y - point.y);

    if (firstLength < Math.max(3, totalLength * 0.18)) continue;
    if (secondLength < Math.max(3, totalLength * 0.18)) continue;

    const turn = turnAngleDegrees(start, point, end);
    if (turn < 24 || turn > 150) continue;

    const error = averageTwoSegmentDeviation(points, point);
    if (!best || error < best.error) best = { point, error, turn };
  }

  if (!best) return null;

  // If the drawn shape closely fits two straight segments, treat it as a straight break.
  // If not, keep it as a rounded/curved freehand route.
  const allowedError = Math.max(1.15, totalLength * 0.065);
  return best.error <= allowedError ? best.point : null;
}

function cleanDrawnPoints(points: FieldPoint[]) {
  if (points.length <= 2) return points;

  const start = points[0];
  const end = points[points.length - 1];
  const lineLength = Math.max(
    0.001,
    Math.hypot(end.x - start.x, end.y - start.y),
  );
  const averageDeviation =
    points.reduce(
      (sum, point) => sum + distancePointToLine(point, start, end),
      0,
    ) / points.length;

  // 1) Mostly straight = snap into a perfect straight line.
  if (averageDeviation < Math.max(0.6, lineLength * 0.035)) {
    return [start, end];
  }

  // 2) Mostly two straight segments = snap into a straight route break.
  // This is what makes freehand outs/ins/corners/posts look like playbook routes,
  // not rounded corners.
  const sharpBreakPoint = findSharpBreakPoint(points);
  if (sharpBreakPoint) {
    return [start, sharpBreakPoint, end];
  }

  // 3) True curve/rounded path = simplify shaky hand movement but keep the curve.
  const cleaned: FieldPoint[] = [start];

  for (let i = 1; i < points.length - 1; i++) {
    const last = cleaned[cleaned.length - 1];
    const current = points[i];

    if (Math.hypot(current.x - last.x, current.y - last.y) >= 1.5) {
      cleaned.push(current);
    }
  }

  cleaned.push(end);
  return cleaned;
}

function resampleFreehandPoints(
  points: FieldPoint[],
  spacing = 1.15,
): FieldPoint[] {
  if (points.length <= 2) return points.map((point) => ({ ...point }));

  const result: FieldPoint[] = [{ ...points[0] }];
  let previous = { ...points[0] };
  let carried = 0;

  for (let index = 1; index < points.length; index++) {
    const target = points[index];
    let dx = target.x - previous.x;
    let dy = target.y - previous.y;
    let distance = Math.hypot(dx, dy);

    if (distance === 0) continue;

    while (carried + distance >= spacing) {
      const needed = spacing - carried;
      const ratio = needed / distance;
      previous = {
        x: previous.x + dx * ratio,
        y: previous.y + dy * ratio,
      };
      result.push({ ...previous });

      dx = target.x - previous.x;
      dy = target.y - previous.y;
      distance = Math.hypot(dx, dy);
      carried = 0;

      if (distance === 0) break;
    }

    carried += distance;
    previous = { ...target };
  }

  const last = points[points.length - 1];
  const resultLast = result[result.length - 1];

  if (Math.hypot(last.x - resultLast.x, last.y - resultLast.y) > 0.15) {
    result.push({ ...last });
  } else {
    result[result.length - 1] = { ...last };
  }

  return result;
}

function chaikinSmoothPoints(
  points: FieldPoint[],
  passes = 2,
): FieldPoint[] {
  if (points.length <= 2) return points.map((point) => ({ ...point }));

  let current = points.map((point) => ({ ...point }));

  for (let pass = 0; pass < passes; pass++) {
    const next: FieldPoint[] = [{ ...current[0] }];

    for (let index = 0; index < current.length - 1; index++) {
      const first = current[index];
      const second = current[index + 1];

      next.push({
        x: first.x * 0.75 + second.x * 0.25,
        y: first.y * 0.75 + second.y * 0.25,
      });
      next.push({
        x: first.x * 0.25 + second.x * 0.75,
        y: first.y * 0.25 + second.y * 0.75,
      });
    }

    next.push({ ...current[current.length - 1] });
    current = next;
  }

  return current;
}

function cleanCurvedDrawnPoints(points: FieldPoint[]) {
  if (points.length <= 2) return points;

  // Normalize the Pencil/mouse samples so a shaky hand does not create dozens
  // of tiny control points.
  const resampled = resampleFreehandPoints(points, 1.35);

  // Smooth the stored anchors before rendering them as cubic Bézier curves.
  const smoothed = chaikinSmoothPoints(resampled, 2);

  // Reduce redundant anchors while keeping the intended shape.
  const simplified: FieldPoint[] = [smoothed[0]];

  for (let index = 1; index < smoothed.length - 1; index++) {
    const lastKept = simplified[simplified.length - 1];
    const current = smoothed[index];

    if (Math.hypot(current.x - lastKept.x, current.y - lastKept.y) >= 0.9) {
      simplified.push(current);
    }
  }

  simplified.push(smoothed[smoothed.length - 1]);

  // Preserve exact endpoints for player anchoring and arrowhead direction.
  simplified[0] = { ...points[0] };
  simplified[simplified.length - 1] = { ...points[points.length - 1] };

  return simplified;
}

function smoothPath(points: FieldPoint[]) {
  if (points.length < 2) return "";

  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  // Three-point paths are intentional sharp football route breaks.
  // Keep these as crisp straight segments instead of rounding the corner.
  if (points.length === 3) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y} L ${points[2].x} ${points[2].y}`;
  }

  // Convert the stored freehand points into a smooth cubic Bézier path.
  // This is a Catmull-Rom-to-Bézier conversion, which lets the curve pass
  // through the coach's actual points while removing the jagged appearance.
  const tension = 0.92;
  let path = `M ${points[0].x} ${points[0].y}`;

  for (let index = 0; index < points.length - 1; index++) {
    const previous = points[Math.max(0, index - 1)];
    const current = points[index];
    const next = points[index + 1];
    const afterNext = points[Math.min(points.length - 1, index + 2)];

    const control1 = {
      x: current.x + ((next.x - previous.x) / 6) * tension,
      y: current.y + ((next.y - previous.y) / 6) * tension,
    };

    const control2 = {
      x: next.x - ((afterNext.x - current.x) / 6) * tension,
      y: next.y - ((afterNext.y - current.y) / 6) * tension,
    };

    path += ` C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${next.x} ${next.y}`;
  }

  return path;
}

function straightPath(points: FieldPoint[]) {
  if (points.length < 2) return "";
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");
}

function packagePoint(x: number, yardsFromGoal: number): FieldPoint {
  return { x, y: fieldYFromYards(Math.max(0, Math.min(50, yardsFromGoal))) };
}

function packageLine(
  id: string,
  style: DrawLineStyle,
  mode: DrawLineMode,
  points: FieldPoint[],
): DrawLine {
  return { id: `${DEFENSIVE_PACKAGE_LINE_PREFIX}${id}`, style, mode, points };
}

function removeDefensivePackageLines(lines: DrawLine[]) {
  return lines.filter(
    (line) => !line.id.startsWith(DEFENSIVE_PACKAGE_LINE_PREFIX),
  );
}

function zoneBubble(
  id: string,
  owner: string,
  label: string,
  x: number,
  yardsFromGoal: number,
  width: number,
  height: number,
  ownerId?: string,
): ZoneCoverageBubble {
  return { id, owner, ownerId, label, x, yardsFromGoal, width, height };
}

function buildCoverageBubbles(
  coverage: DefensiveCoveragePreset,
): ZoneCoverageBubble[] {
  const deep = LOS_YARDS - 15;
  const curl = LOS_YARDS - 8;
  const flat = LOS_YARDS - 5;

  if (coverage === "Cover 2") {
    return [
      zoneBubble("cov2-left-half", "FS", "DEEP 1/2", 30, deep, 36, 17),
      zoneBubble("cov2-right-half", "SS", "DEEP 1/2", 70, deep, 36, 17),
      zoneBubble("cov2-left-flat", "CB", "FLAT", 17, flat, 18, 10),
      zoneBubble("cov2-right-flat", "CB", "FLAT", 83, flat, 18, 10),
      zoneBubble("cov2-hook-l", "W", "HOOK", 43, curl, 18, 10),
      zoneBubble("cov2-hook-r", "M", "HOOK", 57, curl, 18, 10),
    ];
  }

  if (coverage === "Cover 3") {
    return [
      zoneBubble("cov3-left-third", "CB", "DEEP 1/3", 22, deep, 28, 18),
      zoneBubble("cov3-middle-third", "FS", "DEEP 1/3", 50, deep, 28, 18),
      zoneBubble("cov3-right-third", "CB", "DEEP 1/3", 78, deep, 28, 18),
      zoneBubble("cov3-left-flat", "S", "FLAT", 20, flat, 20, 10),
      zoneBubble("cov3-curl-l", "W", "CURL", 40, curl, 18, 10),
      zoneBubble("cov3-curl-r", "M", "CURL", 60, curl, 18, 10),
      zoneBubble("cov3-right-flat", "SS", "FLAT", 80, flat, 20, 10),
    ];
  }

  if (coverage === "Cover 4") {
    return [
      zoneBubble("cov4-q1", "CB", "DEEP 1/4", 18, deep, 22, 18),
      zoneBubble("cov4-q2", "FS", "DEEP 1/4", 40, deep, 22, 18),
      zoneBubble("cov4-q3", "SS", "DEEP 1/4", 60, deep, 22, 18),
      zoneBubble("cov4-q4", "CB", "DEEP 1/4", 82, deep, 22, 18),
      zoneBubble("cov4-flat-l", "S", "FLAT", 20, flat, 20, 10),
      zoneBubble("cov4-hook-l", "W", "HOOK", 42, curl, 18, 10),
      zoneBubble("cov4-hook-r", "M", "HOOK", 58, curl, 18, 10),
      zoneBubble("cov4-flat-r", "SS", "FLAT", 80, flat, 20, 10),
    ];
  }

  // Cover 1 / Man Free keep a realistic free safety zone bubble.
  if (coverage === "Cover 1" || coverage === "Man Free") {
    return [
      zoneBubble("cov1-free", "FS", "FREE / POST", 50, LOS_YARDS - 16, 34, 17),
    ];
  }

  // Cover 0 is pure man pressure, so it intentionally has no zone bubbles.
  return [];
}

function coverageAssignmentsForDisplay(coverage: DefensiveCoveragePreset) {
  const bubbles = buildCoverageBubbles(coverage);
  const assignments = bubbles.map(
    (bubble) => `${bubble.owner}: ${bubble.label}`,
  );
  if (coverage === "Cover 0")
    return ["No deep help — all eligible receivers are man matched."];
  if (coverage === "Cover 1" || coverage === "Man Free")
    return [
      "FS: FREE / POST",
      "Corners/LBs/Safeties: man matched by assignment",
      ...assignments.filter((item) => !item.startsWith("FS:")),
    ];
  return assignments;
}

function buildCoverageLines(coverage: DefensiveCoveragePreset): DrawLine[] {
  // Zone coverage is now shown with translucent bubbles instead of dotted route-style lines.
  // Man coverage is shown with defender-to-receiver assignment lines created in the UI.
  return [];
}

function buildPressureLines(pressure: DefensivePressurePreset): DrawLine[] {
  if (pressure === "None") return [];
  const targetA = packagePoint(53, LOS_YARDS + 1.5);
  const targetB = packagePoint(55, LOS_YARDS + 1.5);
  const edgeLeft = packagePoint(44, LOS_YARDS + 1.5);
  const edgeRight = packagePoint(64, LOS_YARDS + 1.5);

  if (pressure === "Mike A")
    return [
      packageLine("press-mike-a", "solid", "straight", [
        packagePoint(54, LOS_YARDS - 4.5),
        targetA,
      ]),
    ];
  if (pressure === "Sam Edge")
    return [
      packageLine("press-sam-edge", "solid", "straight", [
        packagePoint(34, LOS_YARDS - 4.5),
        edgeLeft,
      ]),
    ];
  if (pressure === "Will Edge")
    return [
      packageLine("press-will-edge", "solid", "straight", [
        packagePoint(70, LOS_YARDS - 4.5),
        edgeRight,
      ]),
    ];
  if (pressure === "Double A")
    return [
      packageLine("press-a-left", "solid", "straight", [
        packagePoint(48, LOS_YARDS - 4.5),
        targetA,
      ]),
      packageLine("press-a-right", "solid", "straight", [
        packagePoint(60, LOS_YARDS - 4.5),
        targetB,
      ]),
    ];
  if (pressure === "Nickel Cat")
    return [
      packageLine("press-nickel-cat", "solid", "straight", [
        packagePoint(80, LOS_YARDS - 6),
        edgeRight,
      ]),
    ];

  return [
    packageLine("press-fire-sam", "solid", "straight", [
      packagePoint(34, LOS_YARDS - 4.5),
      edgeLeft,
    ]),
    packageLine("press-fire-mike", "solid", "straight", [
      packagePoint(54, LOS_YARDS - 4.5),
      targetA,
    ]),
    packageLine("press-fire-drop", "dotted", "curve", [
      packagePoint(63, LOS_YARDS - 1),
      packagePoint(66, LOS_YARDS - 4),
      packagePoint(70, LOS_YARDS - 7),
    ]),
  ];
}

function buildDefensivePackageLines(
  coverage: DefensiveCoveragePreset,
  pressure: DefensivePressurePreset,
): DrawLine[] {
  return [...buildCoverageLines(coverage), ...buildPressureLines(pressure)];
}

const cardStyle: React.CSSProperties = {
  background: "rgba(2, 8, 23, 0.78)",
  backdropFilter: "blur(18px)",
  border: "1px solid rgba(255,255,255,.10)",
  borderRadius: 22,
  boxShadow:
    "0 18px 48px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.05)",
};

const panelHeaderStyle: React.CSSProperties = {
  fontSize: 11,
  color: "#f87171",
  fontWeight: 950,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  minWidth: 0,
  background: "#090b10",
  color: "white",
  border: "1px solid rgba(255,255,255,.12)",
  borderRadius: 10,
  padding: "10px 12px",
  outline: "none",
  fontSize: 14,
};

const COACHBOARD_COLOR_OPTIONS = [
  { name: "White", value: "#f3f4f6" },
  { name: "Gold", value: "#facc15" },
  { name: "Blue", value: "#38bdf8" },
  { name: "Red", value: "#dc2626" },
  { name: "Green", value: "#22c55e" },
  { name: "Purple", value: "#a855f7" },
  { name: "Orange", value: "#f97316" },
  { name: "Pink", value: "#ec4899" },
];

function readableTextColor(background: string) {
  const hex = background.replace("#", "");
  if (hex.length !== 6) return "white";
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 160 ? "black" : "white";
}

function getDefaultPlayerColor(
  player: Player,
  blackWhiteMode: boolean,
  teamBranding: TeamBranding
) {
  // Manual color picks still override the automatic defaults.
  if (player.color) return player.color;

  // Defense always defaults to a white square with black outline/text.
  if (player.side === "defense") return "#FFFFFF";

  // Offensive skill players keep their position colors in every field mode,
  // including Black & White Mode.
  switch (player.id) {
    case "qb":
      return "#FACC15"; // Gold
    case "hb":
      return "#22C55E"; // Green
    case "x":
      return "#3B82F6"; // Blue
    case "y":
      return "#A855F7"; // Purple
    case "z":
      return "#EF4444"; // Red
    case "h":
      return "#F97316"; // Orange
    case "lt":
    case "lg":
    case "g1":
    case "c":
    case "g2":
    case "rg":
    case "rt":
      return blackWhiteMode ? "#FFFFFF" : "#F3F4F6";
    default:
      return blackWhiteMode
        ? "#FFFFFF"
        : teamBranding.primaryColor || DEFAULT_TEAM_BRANDING.primaryColor;
  }
}

function getPlayerLabelFontSize(
  label: string,
  baseFontPx: number,
  isReadPlayer = false,
) {
  const length = label.trim().length;

  let scale = 1;

  if (length === 3) scale = 0.78;
  else if (length === 4) scale = 0.62;
  else if (length >= 5) scale = 0.52;

  if (isReadPlayer) {
    scale *= 0.72;
  }

  return Math.max(5.5, baseFontPx * scale);
}

function getPlayerTextColor(player: Player, fillColor: string) {
  if (player.side === "defense") return "#000000";
  return fillColor.toUpperCase() === "#FFFFFF" ||
    fillColor.toUpperCase() === "#F3F4F6"
    ? "#000000"
    : readableTextColor(fillColor);
}

function getPlayerDefaultBorderColor(player: Player, fillColor: string) {
  if (player.side === "defense") return "#000000";
  return fillColor.toUpperCase() === "#FFFFFF" ||
    fillColor.toUpperCase() === "#F3F4F6"
    ? "#000000"
    : readableTextColor(fillColor);
}

function ColorSwatches({
  selectedColor,
  onSelect,
}: {
  selectedColor: string;
  onSelect: (color: string) => void;
}) {
  return (
    <div
      style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 6 }}
    >
      {COACHBOARD_COLOR_OPTIONS.map((color) => (
        <button
          key={color.value}
          title={color.name}
          aria-label={color.name}
          onClick={() => onSelect(color.value)}
          style={{
            width: "100%",
            aspectRatio: "1 / 1",
            minHeight: 28,
            borderRadius: 999,
            background: color.value,
            border:
              selectedColor === color.value
                ? "3px solid #ffffff"
                : "2px solid rgba(0,0,0,.65)",
            boxShadow:
              selectedColor === color.value
                ? "0 0 0 2px rgba(250,204,21,.75), 0 8px 18px rgba(0,0,0,.35)"
                : "0 5px 12px rgba(0,0,0,.28)",
            cursor: "pointer",
          }}
        />
      ))}
    </div>
  );
}

const buttonBase: React.CSSProperties = {
  border: "1px solid rgba(255,255,255,0.10)",
  borderRadius: 14,
  padding: "10px 12px",
  fontWeight: 900,
  cursor: "pointer",
  transition:
    "background .15s ease, transform .15s ease, border .15s ease, box-shadow .15s ease",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,.06), 0 8px 18px rgba(0,0,0,.22)",
};

function SmallButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        ...buttonBase,
        background: active
          ? "linear-gradient(180deg, #ef4444 0%, #991b1b 100%)"
          : "linear-gradient(180deg, rgba(31,41,55,.92) 0%, rgba(12,16,23,.95) 100%)",
        color: "white",
        border: active
          ? "1px solid rgba(248,113,113,.9)"
          : "1px solid rgba(255,255,255,.10)",
        boxShadow: active
          ? "0 0 0 1px rgba(255,255,255,.12) inset, 0 12px 24px rgba(220,38,38,.28)"
          : "inset 0 1px 0 rgba(255,255,255,.05), 0 8px 18px rgba(0,0,0,.25)",
      }}
    >
      {label}
    </button>
  );
}


// Whiteboard-only print/export utilities. These operate on a DOM copy, not on
// React state or stored formations, so exporting never changes the live board.
// Both print and PDF export use landscape Letter paper. If the field canvas is
// taller than it is wide, rotate its pixels as one image so it fills much more
// of the landscape page without cropping/stretching any players or routes.
function orientCoachBoardCanvasForLandscape(
  source: HTMLCanvasElement,
): HTMLCanvasElement {
  if (source.width >= source.height) return source;

  const rotated = document.createElement("canvas");
  rotated.width = source.height;
  rotated.height = source.width;
  const context = rotated.getContext("2d");
  if (!context) {
    throw new Error("Could not prepare the landscape whiteboard image.");
  }
  context.translate(rotated.width, 0);
  context.rotate(Math.PI / 2);
  context.drawImage(source, 0, 0);
  return rotated;
}

// Export the complete whiteboard as a single-page, landscape Letter PDF.
// No play-name box, notes panel, headings or editable form fields are added.
// The field proportions are preserved; no content is cropped or stretched.
function makeCoachBoardLandscapePdf(
  jpegBytes: Uint8Array,
  imageWidth: number,
  imageHeight: number,
): Blob {
  const pageWidth = 792; // 11 inches
  const pageHeight = 612; // 8.5 inches
  // Maximize printable area while keeping a small safety inset for printers.
  const margin = 8;
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = pageHeight - margin * 2;
  const imageScale = Math.min(
    maxWidth / Math.max(1, imageWidth),
    maxHeight / Math.max(1, imageHeight),
  );
  const drawWidth = imageWidth * imageScale;
  const drawHeight = imageHeight * imageScale;
  const drawX = (pageWidth - drawWidth) / 2;
  const drawY = (pageHeight - drawHeight) / 2;
  const number = (value: number) => Number(value.toFixed(4)).toString();

  const pageDrawing = [
    'q',
    '1 1 1 rg',
    `0 0 ${pageWidth} ${pageHeight} re f`,
    'Q',
    'q',
    `${number(drawWidth)} 0 0 ${number(drawHeight)} ${number(drawX)} ${number(drawY)} cm`,
    '/FieldImage Do',
    'Q',
  ].join('\n') + '\n';

  const encode = (value: string) => new TextEncoder().encode(value);
  const imageHeader =
    `<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} ` +
    `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`;
  const headerBytes = encode(imageHeader);
  const endStream = encode('\nendstream');
  const imageStream = new Uint8Array(headerBytes.length + jpegBytes.length + endStream.length);
  imageStream.set(headerBytes, 0);
  imageStream.set(jpegBytes, headerBytes.length);
  imageStream.set(endStream, headerBytes.length + jpegBytes.length);
  const drawingBytes = encode(pageDrawing);

  // A minimal five-object PDF: catalog, pages, page, JPEG image, drawing stream.
  const objects: (string | Uint8Array)[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
      '/Resources << /XObject << /FieldImage 4 0 R >> >> /Contents 5 0 R >>',
    imageStream,
    `<< /Length ${drawingBytes.length} >>\nstream\n${pageDrawing}endstream`,
  ];

  // Write exact byte offsets: JPEG image data must not be encoded as text.
  const pieces: Uint8Array[] = [];
  let length = 0;
  const append = (bytes: Uint8Array) => {
    pieces.push(bytes);
    length += bytes.length;
  };
  const appendText = (value: string) => append(encode(value));
  appendText('%PDF-1.7\n%CoachBoard whiteboard PDF\n');
  const offsets: number[] = [0];
  objects.forEach((object, index) => {
    offsets.push(length);
    appendText(`${index + 1} 0 obj\n`);
    append(typeof object === 'string' ? encode(object) : object);
    appendText('\nendobj\n');
  });
  const xrefStart = length;
  appendText(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  offsets.slice(1).forEach((offset) => {
    appendText(`${String(offset).padStart(10, '0')} 00000 n \n`);
  });
  appendText(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n` +
      `startxref\n${xrefStart}\n%%EOF\n`,
  );
  const pdf = new Uint8Array(length);
  let cursor = 0;
  pieces.forEach((piece) => {
    pdf.set(piece, cursor);
    cursor += piece.length;
  });
  return new Blob([pdf.buffer as ArrayBuffer], { type: 'application/pdf' });
}

// Export each player exactly where its on-screen button is anchored. We use
// the field's own CSS coordinate system (offsetLeft / offsetTop), not viewport
// rectangles; mixing viewport coordinates with html2canvas's off-screen clone
// caused the PDF icons to grow and shift on scrolled/zoomed pages.
type CoachBoardPdfPlayerMarker = {
  label: string;
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  shape: "circle" | "square" | "triangle";
  radius: number;
  fill: string;
  textColor: string;
  stroke: string;
  strokeWidth: number;
  fontFamily: string;
  fontWeight: string;
  fontSize: number;
  letterSpacing: string;
  zIndex: number;
  domOrder: number;
};

function measureCoachBoardPdfPlayers(source: HTMLDivElement): CoachBoardPdfPlayerMarker[] {
  return Array.from(
    source.querySelectorAll<HTMLButtonElement>('[data-coachboard-player-label="true"]'),
  ).map((button, domOrder) => {
    const style = window.getComputedStyle(button);
    // The real player uses translate(-50%, -50%) scale(s), so the button's
    // CSS top/left ARE its visual center. offsetLeft/Top do not include page
    // scrolling or parent transforms, unlike getBoundingClientRect().
    const transform = style.transform;
    const matrix = transform !== "none" ? new DOMMatrixReadOnly(transform) : null;
    const scaleX = matrix ? Math.hypot(matrix.a, matrix.b) : 1;
    const scaleY = matrix ? Math.hypot(matrix.c, matrix.d) : 1;
    const circle = style.borderTopLeftRadius.includes("%") ||
      style.borderTopLeftRadius === "50%";
    const triangle = style.clipPath.includes("polygon(");
    return {
      label: button.textContent?.trim() ?? "",
      // Computed left/top are fractional CSS coordinates, relative to the
      // field's padding box. Add its border inset to match the captured image.
      centerX: source.clientLeft + Number.parseFloat(style.left),
      centerY: source.clientTop + Number.parseFloat(style.top),
      width: button.offsetWidth * scaleX,
      height: button.offsetHeight * scaleY,
      shape: triangle ? "triangle" : circle ? "circle" : "square",
      radius: Number.parseFloat(style.borderTopLeftRadius) * scaleX || 0,
      fill: style.backgroundColor || "white",
      textColor: style.color || "black",
      stroke: style.borderTopColor || "black",
      strokeWidth: (Number.parseFloat(style.borderTopWidth) || 0) * scaleX,
      fontFamily: style.fontFamily || "Arial, sans-serif",
      fontWeight: style.fontWeight || "900",
      fontSize: (Number.parseFloat(style.fontSize) || 12) * scaleY,
      letterSpacing: style.letterSpacing,
      zIndex: Number.parseInt(style.zIndex, 10) || 0,
      domOrder,
    };
  });
}

function drawCoachBoardPlayersInExportClone(
  doc: Document,
  field: HTMLDivElement,
  width: number,
  height: number,
  markers: CoachBoardPdfPlayerMarker[],
) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = doc.createElementNS(ns, "svg");
  svg.setAttribute("xmlns", ns);
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("aria-hidden", "true");
  svg.style.position = "absolute";
  svg.style.left = "0";
  svg.style.top = "0";
  svg.style.width = "100%";
  svg.style.height = "100%";
  svg.style.zIndex = "2600";
  svg.style.pointerEvents = "none";
  svg.style.overflow = "visible";

  const add = (tag: string, parent: Element, attrs: Record<string, string>) => {
    const child = doc.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, value]) => child.setAttribute(key, value));
    parent.appendChild(child);
    return child;
  };

  // Original buttons are above the route and annotation SVGs; the overlay
  // retains that layering and renders the label together with each icon.
  markers
    .slice()
    .sort((a, b) => a.zIndex - b.zIndex || a.domOrder - b.domOrder)
    .forEach((marker) => {
      const x = marker.centerX;
      const y = marker.centerY;
      const w = Math.max(2, marker.width);
      const h = Math.max(2, marker.height);
      const strokeWidth = marker.strokeWidth;
      const group = add("g", svg, {});
      const common = {
        "fill": marker.fill,
        "stroke": marker.stroke,
        "stroke-width": String(strokeWidth),
      };
      if (marker.shape === "circle") {
        add("ellipse", group, {
          "cx": String(x), "cy": String(y),
          "rx": String(Math.max(1, (w - strokeWidth) / 2)),
          "ry": String(Math.max(1, (h - strokeWidth) / 2)),
          ...common,
        });
      } else if (marker.shape === "triangle") {
        add("polygon", group, {
          "points": `${x},${y - h / 2 + strokeWidth} ${x - w / 2 + strokeWidth},${y + h / 2 - strokeWidth} ${x + w / 2 - strokeWidth},${y + h / 2 - strokeWidth}`,
          ...common,
        });
      } else {
        add("rect", group, {
          "x": String(x - w / 2 + strokeWidth / 2),
          "y": String(y - h / 2 + strokeWidth / 2),
          "width": String(Math.max(1, w - strokeWidth)),
          "height": String(Math.max(1, h - strokeWidth)),
          "rx": String(Math.min(marker.radius, w / 2, h / 2)),
          "ry": String(Math.min(marker.radius, w / 2, h / 2)),
          ...common,
        });
      }
      if (marker.label) {
        const label = add("text", group, {
          "x": String(x),
          "y": String(y + (marker.shape === "triangle" ? h * 0.08 : 0)),
          "fill": marker.textColor,
          "stroke": "none",
          "text-anchor": "middle",
          "dominant-baseline": "central",
          "alignment-baseline": "middle",
          "font-family": marker.fontFamily,
          "font-weight": marker.fontWeight,
          "font-size": String(marker.fontSize),
        });
        if (marker.letterSpacing !== "normal") {
          label.setAttribute("letter-spacing", marker.letterSpacing);
        }
        // Fit long position labels inside the icon without disturbing its
        // anchor. Native button sizing is preserved on the actual whiteboard.
        const safeWidth = Math.max(4, w - strokeWidth * 2 - 3);
        const estimatedWidth = marker.fontSize * marker.label.length * 0.62;
        if (estimatedWidth > safeWidth) {
          label.setAttribute("textLength", String(safeWidth));
          label.setAttribute("lengthAdjust", "spacingAndGlyphs");
        }
        label.textContent = marker.label;
      }
    });

  field.appendChild(svg);
}

async function captureCoachBoardFieldCanvas(source: HTMLDivElement): Promise<HTMLCanvasElement> {
  // The field background/yard lines/routes are captured as the browser draws
  // them. Only native <button> player icons are swapped for SVG in a throwaway
  // clone to avoid html2canvas's button text-layout bug.
  const { default: html2canvas } = await import("html2canvas");
  const width = source.offsetWidth;
  const height = source.offsetHeight;
  if (width < 20 || height < 20) {
    throw new Error("Whiteboard is not ready to export. Open the field and retry.");
  }
  const markers = measureCoachBoardPdfPlayers(source);
  if (!markers.length) {
    throw new Error("The whiteboard has no player markers to capture yet.");
  }

  const captured = await html2canvas(source, {
    backgroundColor: "#ffffff",
    // Export in the same CSS space for both the field and player SVG. The
    // library applies pixel scaling to the COMPLETE cloned board as one image.
    scale: Math.min(2, Math.max(1, 2400 / Math.max(width, height))),
    useCORS: true,
    allowTaint: false,
    logging: false,
    // The clone callback is synchronous. The live board is never modified.
    onclone: (documentCopy, fieldCopy) => {
      documentCopy
        .querySelectorAll('[data-coachboard-export-exclude="true"]')
        .forEach((element) => element.remove());
      const clone = fieldCopy as HTMLDivElement;
      // Keep the export clone at the original field dimensions, even if the
      // off-screen capture iframe has a different responsive viewport.
      clone.style.width = `${width}px`;
      clone.style.height = `${height}px`;
      clone.style.minWidth = `${width}px`;
      clone.style.minHeight = `${height}px`;
      clone.style.maxWidth = "none";
      clone.style.maxHeight = "none";
      clone.style.aspectRatio = "auto";
      clone
        .querySelectorAll('[data-coachboard-player-label="true"]')
        .forEach((button) => button.remove());
      drawCoachBoardPlayersInExportClone(documentCopy, clone, width, height, markers);
    },
  });

  if (captured.width < 20 || captured.height < 20) {
    throw new Error("Whiteboard capture was empty. Retry after it finishes rendering.");
  }
  return captured;
}

async function coachBoardFieldAsLandscapePdf(source: HTMLDivElement): Promise<Blob> {
  // Both Print and Download PDF now use exactly the same high-fidelity field
  // capture. This keeps player icons, text, routes and yard lines together.
  const captured = await captureCoachBoardFieldCanvas(source);
  const landscapeCanvas = orientCoachBoardCanvasForLandscape(captured);
  const jpeg = await new Promise<Blob | null>((resolve) => {
    landscapeCanvas.toBlob(resolve, "image/jpeg", 0.94);
  });
  if (!jpeg || jpeg.type !== "image/jpeg") {
    throw new Error("The browser could not create the whiteboard PDF image.");
  }
  return makeCoachBoardLandscapePdf(
    new Uint8Array(await jpeg.arrayBuffer()),
    landscapeCanvas.width,
    landscapeCanvas.height,
  );
}

type RoomCoach = {
  userId: string;
  name: string;
  joinedAt: string;
};

type OrganizationRole = "owner" | "admin" | "coach" | "viewer";

type CoachBoardOrganization = {
  team_id: string;
  team_name: string;
  season: number;
  invite_code: string | null;
  role: OrganizationRole;
  football_type: FootballTeamSize;
  field_template: FieldTemplate;
};

type CoachBoardOrganizationMember = {
  user_id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: OrganizationRole;
  joined_at: string | null;
};

function generateTeamCode(length = 6) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const values = new Uint32Array(length);

  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(values);
  } else {
    for (let i = 0; i < length; i++) {
      values[i] = Math.floor(Math.random() * alphabet.length);
    }
  }

  return Array.from(values)
    .map((value) => alphabet[value % alphabet.length])
    .join("");
}

function cleanTeamCode(value: string) {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

function getProfileFullName(user: User | null) {
  const firstName = user?.user_metadata?.first_name?.trim?.() ?? "";
  const lastName = user?.user_metadata?.last_name?.trim?.() ?? "";
  const fullNameFromParts = `${firstName} ${lastName}`.trim();

  return (
    fullNameFromParts ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split("@")[0] ||
    "Unknown Coach"
  );
}

function getCoachDisplayName(user: User | null) {
  const profileName = getProfileFullName(user);

  return profileName.toLowerCase().startsWith("coach:")
    ? profileName
    : `Coach: ${profileName}`;
}

function CoachBoardWebApp() {
  const [teamCode, setTeamCode] = useState("");
  const [teamCodeInput, setTeamCodeInput] = useState("");
  const [roomCoaches, setRoomCoaches] = useState<RoomCoach[]>([]);
  const [showGamedayRoom, setShowGamedayRoom] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");

  const [showCoachProfile, setShowCoachProfile] = useState(false);
  const [profileFirstName, setProfileFirstName] = useState("");
  const [profileLastName, setProfileLastName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profileNewPassword, setProfileNewPassword] = useState("");
  const [profileConfirmPassword, setProfileConfirmPassword] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");

  const [organization, setOrganization] =
    useState<CoachBoardOrganization | null>(null);

  const [organizationMembers, setOrganizationMembers] = useState<
    CoachBoardOrganizationMember[]
  >([]);
  const [organizationMembersLoading, setOrganizationMembersLoading] =
    useState(false);
  const [organizationMemberActionId, setOrganizationMemberActionId] =
    useState<string | null>(null);
  const [organizationMembersError, setOrganizationMembersError] = useState("");
  const [organizationMembersMessage, setOrganizationMembersMessage] =
    useState("");
  const [organizationChecked, setOrganizationChecked] = useState(false);
  const [organizationMode, setOrganizationMode] =
    useState<"choose" | "create" | "join">("choose");
  const [organizationName, setOrganizationName] = useState("");
  const [organizationSeason, setOrganizationSeason] = useState("");
  const [organizationInviteCode, setOrganizationInviteCode] = useState("");
  const [organizationSaving, setOrganizationSaving] = useState(false);
  const [organizationError, setOrganizationError] = useState("");
  const [showOrganizationPanel, setShowOrganizationPanel] = useState(false);
  const [organizationCodeCopied, setOrganizationCodeCopied] = useState(false);
  const [organizationLinkCopied, setOrganizationLinkCopied] = useState(false);

  const ROOM_ID = teamCode ? `coachboard-gameday-${teamCode}` : "";
  const [footballTeamSize, setFootballTeamSize] = useState<FootballTeamSize>(
    DEFAULT_FOOTBALL_TEAM_SIZE,
  );
  const [footballTeamSizeHydrated, setFootballTeamSizeHydrated] =
    useState(false);
  const [coachFocus, setCoachFocus] = useState<CoachFocus>(DEFAULT_COACH_FOCUS);
  const [specialTeamsPreset, setSpecialTeamsPreset] =
    useState<SpecialTeamsPreset>("Punt");
  const [nineManFieldLength, setNineManFieldLength] =
    useState<NineManFieldLength>("80");
  const [offensePlayers, setOffensePlayers] = useState<Player[]>(() =>
    getDefaultOffensePlayers(DEFAULT_FOOTBALL_TEAM_SIZE),
  );
  const middleOffensePlayersRef = useRef<Player[]>(
    getDefaultOffensePlayers(DEFAULT_FOOTBALL_TEAM_SIZE),
  );
  const [defensePlayers, setDefensePlayers] = useState<Player[]>(() =>
    getDefaultDefensePlayers(DEFAULT_FOOTBALL_TEAM_SIZE),
  );
  const middleDefensePlayersRef = useRef<Player[]>(
    getDefaultDefensePlayers(DEFAULT_FOOTBALL_TEAM_SIZE),
  );
  const [selectedDefenseFront, setSelectedDefenseFront] =
    useState<DefensePreset>("4-3 Over");
  const [selectedDefensiveCoverage, setSelectedDefensiveCoverage] =
    useState<DefensiveCoveragePreset>("Cover 3");
  const [selectedDefensivePressure, setSelectedDefensivePressure] =
    useState<DefensivePressurePreset>("None");
  const [showCoverageOverlay, setShowCoverageOverlay] = useState(false);
  const [showPressureOverlay, setShowPressureOverlay] = useState(false);
  const [manAssignments, setManAssignments] = useState<Record<string, string>>(
    {},
  );
  const [zoneAssignments, setZoneAssignments] = useState<
    CustomZoneAssignment[]
  >([]);
  const zoneAssignmentsRef = useRef<CustomZoneAssignment[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);


  const [zoneDraftId, setZoneDraftId] = useState<string | null>(null);
  const [zoneDrag, setZoneDrag] = useState<{
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const [selectedFieldItem, setSelectedFieldItem] =
    useState<SelectedFieldItem>(null);
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const [manAssignDefenderId, setManAssignDefenderId] = useState("d1");
  const [manAssignOffenseId, setManAssignOffenseId] = useState("x");
  const [defensivePackageName, setDefensivePackageName] = useState("");
  const [savedDefensivePackages, setSavedDefensivePackages] = useState<
    DefensivePackage[]
  >([]);
  const [selectedPlayerId, setSelectedPlayerId] = useState("z");
  const [selectedSide, setSelectedSide] = useState<Side>("offense");
  const [routes, setRoutes] = useState<RouteModel[]>([]);
  const [routeType, setRouteType] = useState<RouteType>("Corner");
  const [breakDepth, setBreakDepth] = useState(10);
  const [finishDepth, setFinishDepth] = useState(18);
  const [routeColor, setRouteColor] = useState("#facc15");
  const [defensiveReadPlayerIds, setDefensiveReadPlayerIds] = useState<
    string[]
  >([]);
  const [tool, setTool] = useState("Select");
  const [drawingStyle, setDrawingStyle] = useState<DrawLineStyle>("solid");
  const [drawingMode, setDrawingMode] = useState<DrawLineMode>("curve");
  const [drawnLines, setDrawnLines] = useState<DrawLine[]>([]);

  const realtimeChannelRef = useRef<RealtimeChannel | null>(null);
  const realtimeClientIdRef = useRef<string>(crypto.randomUUID());
  const initialBoardStateReceivedRef = useRef(false);
  const drawnLinesRef = useRef<DrawLine[]>([]);
  const routesRef = useRef<RouteModel[]>([]);
  const manAssignmentsRef = useRef<Record<string, string>>({});
  const activeBoardStorageKeyRef = useRef<string | null>(null);
  const activeBoardHadSavedSnapshotRef = useRef(false);
  const restoredBoardWasSpecialTeamsRef = useRef(false);
  const boardStorageInvalidRef = useRef(false);
  const [boardPersistenceReady, setBoardPersistenceReady] = useState(false);

  useEffect(() => {
    drawnLinesRef.current = drawnLines.map((line) => ({ ...line }));
  }, [drawnLines]);

  useEffect(() => {
    routesRef.current = routes.map((route) => ({ ...route }));
  }, [routes]);

  useEffect(() => {
    manAssignmentsRef.current = { ...manAssignments };
  }, [manAssignments]);

  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [lineEditDrag, setLineEditDrag] =
    useState<LineEditDrag | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draggingSide, setDraggingSide] = useState<Side | null>(null);
  const playerLongPressTimerRef = useRef<number | null>(null);
  const playerLongPressStartRef = useRef<{
    playerId: string;
    side: Side;
    pointerId: number;
    x: number;
    y: number;
  } | null>(null);
  const playerLongPressActivatedRef = useRef(false);
  const suppressNextPlayerClickRef = useRef(false);
  const [customPresetName, setCustomPresetName] = useState("");
  const [customOffensePresets, setCustomOffensePresets] = useState<
    CustomOffensePreset[]
  >([]);
  const [showCreateOffenseSet, setShowCreateOffenseSet] = useState(false);
  const [showManageOffenseSets, setShowManageOffenseSets] = useState(false);
  const [showCreatePlay, setShowCreatePlay] = useState(false);
  const [showManagePlays, setShowManagePlays] = useState(false);
  const [showPlayLibrary, setShowPlayLibrary] = useState(false);
  const [showPlaybooks, setShowPlaybooks] = useState(false);
  const [showCreateConcept, setShowCreateConcept] = useState(false);
  const [showManageConcepts, setShowManageConcepts] = useState(false);
  const [selectedPresetDropdownId, setSelectedPresetDropdownId] = useState("");
  const [formationsHydrated, setFormationsHydrated] = useState(false);
  const [savedLibraryHydrated, setSavedLibraryHydrated] = useState(false);
  const [coachFocusHydrated, setCoachFocusHydrated] = useState(false);
  const formationStorageInvalidRef = useRef(false);
  const libraryStorageInvalidKeysRef = useRef<Set<string>>(new Set());
  const [startupRankOneFormationId, setStartupRankOneFormationId] =
    useState("");
  const didOpenRankOneFormationRef = useRef(false);
  const [savedPlayName, setSavedPlayName] = useState("");
  const [savedPlays, setSavedPlays] = useState<SavedPlay[]>([]);
  const [playFolders, setPlayFolders] = useState<PlayFolder[]>([]);
  const [selectedLibraryFolderId, setSelectedLibraryFolderId] =
    useState("root");
  const [newFolderName, setNewFolderName] = useState("");
  const [libraryShareEmail, setLibraryShareEmail] = useState("");
  const [librarySharePermission, setLibrarySharePermission] =
    useState<FolderPermission>("viewer");
  const [selectedPlayId, setSelectedPlayId] = useState("");
  const [selectedPlayFormationId, setSelectedPlayFormationId] = useState("");
  const [playbookName, setPlaybookName] = useState("");
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [selectedPlaybookId, setSelectedPlaybookId] = useState("");
  const [activePlaybookBuildId, setActivePlaybookBuildId] = useState("");
  const [conceptName, setConceptName] = useState("");
  const [playConcepts, setPlayConcepts] = useState<PlayConcept[]>([]);
  const [selectedConceptId, setSelectedConceptId] = useState("");
  const [showGamePlan, setShowGamePlan] = useState(false);
  const [gamePlanName, setGamePlanName] = useState("");
  const [gamePlans, setGamePlans] = useState<GamePlan[]>([]);
  const [selectedGamePlanId, setSelectedGamePlanId] = useState("");
  const [currentGamePlanIndex, setCurrentGamePlanIndex] = useState(0);
  const [activePanelTab, setActivePanelTab] = useState<PanelTab>("player");
  const [draggedTopPresetId, setDraggedTopPresetId] = useState<string | null>(
    null,
  );
  const [fieldFullscreen, setFieldFullscreen] = useState(false);
  const [showFullscreenPlayerPanel, setShowFullscreenPlayerPanel] =
    useState(false);
  const [showFullscreenPlayerDetails, setShowFullscreenPlayerDetails] =
    useState(false);
  const [showFullscreenToolsPanel, setShowFullscreenToolsPanel] =
    useState(false);
  const [showFullscreenQuickToolbar, setShowFullscreenQuickToolbar] =
    useState(true);
  const [fieldPixelHeight, setFieldPixelHeight] = useState(0);
  const [fieldPixelWidth, setFieldPixelWidth] = useState(0);
  const [showTeamSetup, setShowTeamSetup] = useState(false);
  const [teamBranding, setTeamBranding] = useState<TeamBranding>(
    DEFAULT_TEAM_BRANDING,
  );
  const [fieldTemplate, setFieldTemplate] = useState<FieldTemplate>(
    DEFAULT_FIELD_TEMPLATE,
  );
  const [fieldBlackWhiteMode, setFieldBlackWhiteMode] = useState(true);
  const [ballSpot, setBallSpot] = useState<BallSpot>("middle");
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const [exportingWhiteboardPdf, setExportingWhiteboardPdf] = useState(false);
  const whiteboardPdfInProgressRef = useRef(false);
    // Export only the actual field (players, routes, labels, drawings and zones).
    // Neither operation changes saved plays, formations, or whiteboard state.
    async function printWhiteboard() {
      const source = fieldRef.current;
      if (!source) return;

      // Open immediately in the button's click handler so Chrome doesn't
      // block the new window while the asynchronous capture completes.
      const printWindow = window.open("", "_blank", "width=1400,height=950");
      if (!printWindow) {
        window.alert("Allow pop-ups for CoachBoard to print your whiteboard.");
        return;
      }

      // Printing raw cloned HTML allowed Chrome to omit CSS backgrounds and
      // put labels/yard lines in the wrong positions. Print a single image
      // from the SAME verified capture used for Download PDF instead.
      printWindow.document.open();
      printWindow.document.write(`<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<title>CoachBoard - Print Whiteboard</title>
<style>
  @page { size: letter landscape; margin: 0; }
  * { box-sizing: border-box; }
  html, body { padding: 0; margin: 0; background: white; }
  .sheet { width: 11in; height: 8.5in; margin: 0 auto; padding: 0.11in;
    display: flex; align-items: center; justify-content: center;
    overflow: hidden; break-inside: avoid; page-break-inside: avoid; }
  #coachboard-print-image { display: block; width: 100%; height: 100%;
    object-fit: contain; }
  #coachboard-print-status { font: 14px Arial, sans-serif;
    text-align: center; color: #333; margin: 8px; }
  @media print {
    html, body { width: 11in; height: 8.5in; overflow: hidden;
      -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    #coachboard-print-status { display: none; }
    .sheet { width: 11in; height: 8.5in; }
  }
</style></head><body>
<div id="coachboard-print-status">Preparing your whiteboard for printing...</div>
<div class="sheet"><img id="coachboard-print-image" alt="CoachBoard whiteboard" /></div>
</body></html>`);
      printWindow.document.close();

      try {
        const captured = await captureCoachBoardFieldCanvas(source);
        if (printWindow.closed) return;

        const image = printWindow.document.getElementById(
          "coachboard-print-image",
        ) as HTMLImageElement | null;
        const status = printWindow.document.getElementById(
          "coachboard-print-status",
        );
        if (!image) throw new Error("Print image element could not be created.");

        // A PNG embeds the complete green or black-and-white field, black
        // lines, numbered yards, player labels, routes and drawings as pixels.
        // This works even when Chrome disables 'Background graphics'.
        const imageUrl = orientCoachBoardCanvasForLandscape(captured).toDataURL("image/png");
        let printStarted = false;
        const showPrintDialog = () => {
          if (printStarted || printWindow.closed) return;
          printStarted = true;
          if (status) status.style.display = "none";
          printWindow.setTimeout(() => {
            if (printWindow.closed) return;
            printWindow.focus();
            printWindow.print();
          }, 200);
        };
        image.onload = showPrintDialog;
        image.onerror = () => {
          if (status) status.textContent =
            "Unable to load the whiteboard image. Use Download PDF instead.";
        };
        image.src = imageUrl;
        if (image.complete && image.naturalWidth > 0) showPrintDialog();
      } catch (error) {
        console.error("Unable to print the CoachBoard whiteboard:", error);
        if (!printWindow.closed) printWindow.close();
        window.alert(
          "Could not prepare the whiteboard for printing. " +
          "Try Download PDF and print that file instead.",
        );
      }
    }

    async function downloadWhiteboardPdf() {
      const source = fieldRef.current;
      if (!source || whiteboardPdfInProgressRef.current) return;
      whiteboardPdfInProgressRef.current = true;
      setExportingWhiteboardPdf(true);

      try {
        const pdf = await coachBoardFieldAsLandscapePdf(source);
        const url = URL.createObjectURL(pdf);
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
        const link = document.createElement("a");
        link.href = url;
        link.download = `CoachBoard-${coachFocus}-${stamp}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 15000);
      } catch (error) {
        console.error("Unable to download the CoachBoard whiteboard PDF:", error);
        const detail = error instanceof Error ? error.message : "Unknown browser error";
        window.alert(
          `PDF download failed: ${detail}\n\n` +
          "You can still use Print Whiteboard and choose Save as PDF.",
        );
      } finally {
        whiteboardPdfInProgressRef.current = false;
        setExportingWhiteboardPdf(false);
      }
    }

  // Offense/Defense use the same editable board. Special Teams has a separate
  // formation, so remember the normal board before loading a kicking unit.
  // Restoring both arrays (and their middle-hash sources) prevents FG/kickoff
  // players from remaining on the field after changing the active view.
  const standardViewSnapshotRef = useRef<{
    offense: Player[];
    defense: Player[];
    middleOffense: Player[];
    middleDefense: Player[];
    ballSpot: BallSpot;
    selectedPlayId: string;
    selectedPlayFormationId: string;
    activePlaybookBuildId: string;
  } | null>(null);

  // ===============================
  // ===============================
  // PLAYER + UI SCALING SYSTEM
  // ===============================

  // IMPORTANT:
  // playerPx controls the actual field geometry/LOS anchor math.
  // It stays the same in fullscreen so OL/DL/QB spacing never changes.
  const playerPx = Math.max(18, fieldPixelHeight * 0.025);

  // Fullscreen only visually scales the icons after they are positioned.
  const specialTeamsUsesExpandedField =
    coachFocus === "specialTeams" &&
    (specialTeamsPreset === "Kickoff" ||
      specialTeamsPreset === "Kickoff Return");
  const specialTeamsUsesHighSchoolFocusedKickoff =
    specialTeamsUsesExpandedField && fieldTemplate === "highschool";
  const kickoffRule = kickoffRuleForTemplate(fieldTemplate);
  const specialTeamsPlayableYards =
    fieldTemplate === "highschool" &&
    (footballTeamSize === "8man" ||
      footballTeamSize === "6man" ||
      (footballTeamSize === "9man" && nineManFieldLength === "80"))
      ? 80
      : 100;
  const specialTeamsVisibleYards = specialTeamsPlayableYards + 20;

  // This makes them easier to see without moving their field locations.
  const visualPlayerScale = fieldFullscreen
    ? specialTeamsUsesExpandedField
      ? 1.18
      : 1.4
    : 1;
  const visualPlayerPx = playerPx * visualPlayerScale;

  // Keep mini-screen lettering exactly like the original.
  // In fullscreen, the whole icon scales visually through CSS transform.
  const playerFontPx = Math.max(8, playerPx * 0.38);
  const playerBorderPx = Math.max(1.5, playerPx * 0.065);
  const selectedPlayerBorderPx = Math.max(2, playerPx * 0.09);

  // Base line sizing system.
  const lineStroke = Math.max(0.28, playerPx * 0.014);

  const routeStroke = lineStroke;
  const blockStroke = lineStroke;
  const blockCapStroke = lineStroke;

  // Dotted lines need a larger dot diameter in the normal field view.
  // Fullscreen already scales the field up, so the boost can be smaller there.
  const dottedStroke = fieldFullscreen
    ? Math.max(lineStroke * 1.2, 0.42)
    : Math.max(lineStroke * 2.15, 0.72);

  const arrowSize = Math.max(1.15, playerPx * 0.035);
  const blockCapSize = visualPlayerPx * 0.045;

  // Short dash + round caps = true circular dots.
  // Use the dotted stroke for spacing so the pattern stays readable at every size.
  const dashPattern = `${Math.max(0.01, dottedStroke * 0.04)} ${Math.max(
    fieldFullscreen ? 1.45 : 1.15,
    dottedStroke * 2.55,
  )}`;

  const endzoneFontPx = fieldFullscreen
    ? Math.max(40, Math.min(100, fieldPixelHeight * 0.08))
    : Math.max(18, Math.min(42, fieldPixelHeight * 0.045));

  const endzoneLetterSpacing = fieldFullscreen ? "0.08em" : "0.16em";

  const selectedPlayer =
    selectedSide === "offense"
      ? (offensePlayers.find((p) => p.id === selectedPlayerId) ??
        offensePlayers[0])
      : (defensePlayers.find((p) => p.id === selectedPlayerId) ??
        defensePlayers[0]);

  const activeRoute = useMemo(
    () => routes.find((r) => r.playerId === selectedPlayer.id),
    [routes, selectedPlayer],
  );

  useEffect(() => {
    if (selectedSide === "offense") {
      setRouteColor(activeRoute?.color ?? selectedPlayer.color ?? "#facc15");
    }
  }, [
    activeRoute?.color,
    selectedPlayer.color,
    selectedPlayer.id,
    selectedSide,
  ]);

  // Keep the coach's Top 5 in its exact ranked order (1-5).
  // Non-ranked formations can still be grouped cleanly afterward.
  const sortedOffensePresets = [
    ...customOffensePresets.filter((preset) => preset.isMain).slice(0, 5),
    ...customOffensePresets
      .filter((preset) => !preset.isMain)
      .sort((a, b) => Number(!!a.isSystem) - Number(!!b.isSystem)),
  ];

  const visiblePlayFolders = useMemo(() => {
    const userEmail = user?.email?.toLowerCase() ?? "";

    return playFolders.filter((folder) => {
      if (!folder.ownerId || folder.ownerId === user?.id) return true;
      if (
        folder.shareScope === "team" &&
        folder.teamCode &&
        folder.teamCode === teamCode
      )
        return true;
      if (
        folder.sharedWithEmails
          .map((email) => email.toLowerCase())
          .includes(userEmail)
      )
        return true;
      return false;
    });
  }, [playFolders, teamCode, user?.email, user?.id]);

  const currentLibraryFolder = visiblePlayFolders.find(
    (folder) => folder.id === selectedLibraryFolderId,
  );

  const visibleSavedPlays = useMemo(() => {
    const userEmail = user?.email?.toLowerCase() ?? "";

    return savedPlays.filter((play) => {
      const playFolder = playFolders.find(
        (folder) => folder.id === play.folderId,
      );
      const folderIsVisible =
        !play.folderId ||
        play.folderId === "root" ||
        visiblePlayFolders.some((folder) => folder.id === play.folderId);

      if (!folderIsVisible) return false;
      if (!play.ownerId || play.ownerId === user?.id) return true;
      if (
        play.shareScope === "team" &&
        play.teamCode &&
        play.teamCode === teamCode
      )
        return true;
      if (
        (play.sharedWithEmails ?? [])
          .map((email) => email.toLowerCase())
          .includes(userEmail)
      )
        return true;
      if (playFolder?.shareScope === "team" && playFolder.teamCode === teamCode)
        return true;
      if (
        playFolder?.sharedWithEmails
          .map((email) => email.toLowerCase())
          .includes(userEmail)
      )
        return true;
      return false;
    });
  }, [
    playFolders,
    savedPlays,
    teamCode,
    user?.email,
    user?.id,
    visiblePlayFolders,
  ]);

  const playsInSelectedFolder = visibleSavedPlays.filter(
    (play) => (play.folderId ?? "root") === selectedLibraryFolderId,
  );
  function clearWhiteboardForGamedayRoom() {
    // Clear every drawing/assignment that could carry over from the coach's
    // previous local board before entering a Gameday Room.
    drawnLinesRef.current = [];
    setDrawnLines([]);
    routesRef.current = [];
    setRoutes([]);
    zoneAssignmentsRef.current = [];
    setZoneAssignments([]);
    manAssignmentsRef.current = {};
    setManAssignments({});
    setDefensiveReadPlayerIds([]);
    setUndoStack([]);

    setSelectedFieldItem(null);
    setSelectedZoneId(null);
    setZoneDraftId(null);
    setZoneDrag(null);
    setActiveLineId(null);
    setLineEditDrag(null);
    setDraggingId(null);
    setDraggingSide(null);

    setShowCoverageOverlay(false);
    setShowPressureOverlay(false);
    setTool("Select");
  }

  useEffect(() => {
    if (!ROOM_ID || !user) return;

    // Do not clear the board on refresh/reconnect. Room-specific persistence
    // below decides whether to restore an existing board or start this room
    // blank. Whiteboard work should only be destroyed by an explicit clear.
    const channel = supabase.channel(ROOM_ID, {
      config: {
        presence: {
          key: user.id,
        },
      },
    });

    realtimeChannelRef.current = channel;

    channel.on("presence", { event: "sync" }, () => {
      const presenceState = channel.presenceState() as Record<
        string,
        RoomCoach[]
      >;

      const coaches = Object.values(presenceState)
        .flatMap((entries) => entries ?? [])
        .filter((coach) => coach?.userId && coach?.name)
        .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));

      setRoomCoaches(coaches);
    });

    channel.on("broadcast", { event: "board-event" }, ({ payload }) => {
      if (payload.type === "SET_DRAWN_LINES") {
        const nextLines = Array.isArray(payload.drawnLines)
          ? payload.drawnLines
          : [];
        drawnLinesRef.current = nextLines.map((line: DrawLine) => ({ ...line }));
        setDrawnLines(drawnLinesRef.current);
      }

      if (payload.type === "SET_MAN_ASSIGNMENTS") {
        const nextAssignments =
          payload.manAssignments && typeof payload.manAssignments === "object"
            ? payload.manAssignments
            : {};
        manAssignmentsRef.current = { ...nextAssignments };
        setManAssignments(manAssignmentsRef.current);
      }

      if (payload.type === "SET_COACH_FOCUS") {
        setCoachFocus(payload.coachFocus);
      }

      if (payload.type === "SET_SPECIAL_TEAMS_PRESET") {
        setSpecialTeamsPreset(payload.specialTeamsPreset);
      }

      if (payload.type === "SET_READ_KEYS") {
        setDefensiveReadPlayerIds(payload.defensiveReadPlayerIds);
      }

      if (payload.type === "SET_SELECTED_SIDE") {
        // Changing offense/defense view should not destroy whiteboard work.
        // Markup remains until the coach explicitly uses Clear All.
        setSelectedSide(payload.selectedSide);
        setSelectedFieldItem(null);
        setSelectedZoneId(null);
        setZoneDraftId(null);
        setZoneDrag(null);
        setActiveLineId(null);
        setLineEditDrag(null);
      }

      if (payload.type === "REQUEST_BOARD_STATE") {
        if (
          payload.requestingClientId &&
          payload.requestingClientId !== realtimeClientIdRef.current
        ) {
          sendCompleteBoardState(payload.requestingClientId);
        }
        return;
      }

      if (payload.type === "SET_BOARD_STATE") {
        if (
          payload.targetClientId &&
          payload.targetClientId !== realtimeClientIdRef.current
        ) {
          return;
        }

        // When joining, multiple existing coaches may answer the request.
        // Accept the first targeted snapshot only so later responses cannot
        // overwrite it with a slightly older local render.
        if (
          payload.targetClientId === realtimeClientIdRef.current &&
          initialBoardStateReceivedRef.current
        ) {
          return;
        }

        if (payload.targetClientId === realtimeClientIdRef.current) {
          initialBoardStateReceivedRef.current = true;
        }

        const nextLines = Array.isArray(payload.drawnLines)
          ? payload.drawnLines
          : [];
        drawnLinesRef.current = nextLines.map((line: DrawLine) => ({ ...line }));
        setDrawnLines(drawnLinesRef.current);

        const nextRoutes: RouteModel[] = Array.isArray(payload.routes)
          ? (payload.routes as RouteModel[])
          : [];

        routesRef.current = nextRoutes.map((route: RouteModel) => ({
          ...route,
        }));
        setRoutes(routesRef.current);

        const nextZones = Array.isArray(payload.zoneAssignments)
          ? payload.zoneAssignments
          : [];
        zoneAssignmentsRef.current = nextZones.map(
          (zone: CustomZoneAssignment) => ({ ...zone }),
        );
        setZoneAssignments(zoneAssignmentsRef.current);

        const nextAssignments =
          payload.manAssignments && typeof payload.manAssignments === "object"
            ? payload.manAssignments
            : {};
        manAssignmentsRef.current = { ...nextAssignments };
        setManAssignments(manAssignmentsRef.current);
        return;
      }

      if (payload.type === "SET_ROUTES") {
        const nextRoutes: RouteModel[] = Array.isArray(payload.routes)
          ? (payload.routes as RouteModel[])
          : [];

        routesRef.current = nextRoutes.map((route: RouteModel) => ({
          ...route,
        }));
        setRoutes(routesRef.current);
      }

      if (payload.type === "SET_OFFENSE_PLAYERS") {
        setOffensePlayers(payload.offensePlayers);
      }

      if (payload.type === "SET_BALL_SPOT") {
        setBallSpot(payload.ballSpot);
      }

      if (payload.type === "SET_DEFENSE_PLAYERS") {
        setDefensePlayers(payload.defensePlayers);
      }

      if (payload.type === "SET_ZONES") {
        const nextZones = Array.isArray(payload.zoneAssignments)
          ? payload.zoneAssignments
          : [];
        zoneAssignmentsRef.current = nextZones.map(
          (zone: CustomZoneAssignment) => ({ ...zone }),
        );
        setZoneAssignments(zoneAssignmentsRef.current);

        if (
          selectedZoneId &&
          !zoneAssignmentsRef.current.some((zone) => zone.id === selectedZoneId)
        ) {
          setSelectedZoneId(null);
          setSelectedFieldItem(null);
          setZoneDraftId(null);
          setZoneDrag(null);
        }
      }

      if (payload.type === "SET_TEAM_SETUP") {
        setFootballTeamSize(payload.footballTeamSize);
        setOffensePlayers(payload.offensePlayers);
        setDefensePlayers(payload.defensePlayers);
        setSelectedPlayerId(payload.selectedPlayerId);
        setSelectedSide(payload.selectedSide);
        setActivePanelTab(payload.activePanelTab);
        setBallSpot(payload.ballSpot ?? "middle");
        setRoutes(payload.routes);
        setDrawnLines(payload.drawnLines);
      }
    });

    channel.subscribe(async (status) => {
      console.log("REALTIME STATUS:", status);

      if (status === "SUBSCRIBED") {
        await channel.track({
          userId: user.id,
          name: getCoachDisplayName(user),
          joinedAt: new Date().toISOString(),
        });

        // Existing Supabase broadcasts are not replayed to late joiners.
        // Request a fresh authoritative board snapshot as soon as this coach
        // joins so anything already drawn appears immediately.
        window.setTimeout(() => {
          if (!activeBoardHadSavedSnapshotRef.current) {
            requestCompleteBoardState();
          }
        }, 100);
      }
    });

    return () => {
      realtimeChannelRef.current = null;
      setRoomCoaches([]);
      supabase.removeChannel(channel);
    };
  }, [ROOM_ID, user]);

  useEffect(() => {
    const savedCode = localStorage.getItem("coachboard_team_code");

    if (savedCode) {
      setTeamCode(savedCode);
      setTeamCodeInput(savedCode);
    }
  }, []);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setOrganizationChecked(false);
      setOrganization(null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const inviteFromUrl = new URLSearchParams(window.location.search)
      .get("invite")
      ?.trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 12);

    if (!inviteFromUrl) return;

    setOrganizationInviteCode(inviteFromUrl);
    setOrganizationMode("join");
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadOrganization() {
      if (!user) {
        setOrganization(null);
        setOrganizationChecked(true);
        return;
      }

      setOrganizationChecked(false);
      setOrganizationError("");

      const { data, error } = await supabase.rpc(
        "get_my_coachboard_organization",
      );

      if (cancelled) return;

      if (error) {
        setOrganizationError(error.message);
        setOrganization(null);
        setOrganizationChecked(true);
        return;
      }

      const row = Array.isArray(data) ? data[0] : data;
      const nextOrganization =
        (row as CoachBoardOrganization | undefined) ?? null;
      setOrganization(nextOrganization);
      applyOrganizationSettings(nextOrganization);
      setOrganizationChecked(true);
    }

    void loadOrganization();

    return () => {
      cancelled = true;
    };
  }, [user]);
  const selectedZone = selectedZoneId
    ? (zoneAssignments.find((zone) => zone.id === selectedZoneId) ?? null)
    : null;

  async function enterTrueFieldFullscreen() {
    setFieldFullscreen(true);
    setShowFullscreenQuickToolbar(false);
    setShowFullscreenPlayerPanel(false);
    setShowFullscreenToolsPanel(false);

    try {
      if (typeof document !== "undefined" && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch (error) {
      console.warn("Browser fullscreen was not available:", error);
    }
  }

  async function exitTrueFieldFullscreen() {
    setFieldFullscreen(false);
    setShowFullscreenQuickToolbar(false);
    setShowFullscreenPlayerPanel(false);
    setShowFullscreenToolsPanel(false);

    try {
      if (typeof document !== "undefined" && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.warn("Unable to exit browser fullscreen:", error);
    }
  }

  async function toggleTrueFieldFullscreen() {
    if (fieldFullscreen || document.fullscreenElement) {
      await exitTrueFieldFullscreen();
      return;
    }

    await enterTrueFieldFullscreen();
  }

  function updateSelectedZoneRadius(nextRadius: number) {
    if (!selectedZoneId) return;

    const clampedRadius = Math.max(2.5, Math.min(18, nextRadius));

    const nextZones = zoneAssignmentsRef.current.map((zone) =>
      zone.id === selectedZoneId
        ? { ...zone, radius: clampedRadius }
        : { ...zone },
    );

    applyZoneAssignmentsLocally(nextZones);
    broadcastZoneAssignments(nextZones);
  }

  const activeToolLabel = (() => {
    if (tool === "Draw")
      return `${drawingStyle.toUpperCase()} · ${drawingMode.toUpperCase()}`;
    if (tool === "Zone") return "ZONE CIRCLE";
    if (tool === "Man") return "MAN ASSIGNMENT";
    if (tool === "Move") return "MOVE PLAYERS";
    if (selectedFieldItem?.type === "drawnLine") return "DRAWING SELECTED";
    if (selectedFieldItem?.type === "route") return "ROUTE SELECTED";
    if (selectedFieldItem?.type === "zone") return "ZONE SELECTED";
    return "NONE";
  })();

  function cloneDrawnLinesForHistory(lines: DrawLine[]) {
    return lines.map((line) => ({
      ...line,
      points: line.points.map((point) => ({ ...point })),
    }));
  }

  function cloneRoutesForHistory(routeList: RouteModel[]) {
    return routeList.map((route) => ({ ...route }));
  }

  function cloneZonesForHistory(zones: CustomZoneAssignment[]) {
    return zones.map((zone) => ({ ...zone }));
  }

  function pushUndoSnapshot() {
    setUndoStack((current) => [
      ...current.slice(-24),
      {
        drawnLines: cloneDrawnLinesForHistory(drawnLines),
        routes: cloneRoutesForHistory(routes),
        zoneAssignments: cloneZonesForHistory(zoneAssignments),
        manAssignments: { ...manAssignments },
      },
    ]);
  }

  function undoLastAction() {
    setUndoStack((current) => {
      const snapshot = current[current.length - 1];
      if (!snapshot) return current;

      const nextLines = cloneDrawnLinesForHistory(snapshot.drawnLines);
      const nextRoutes = cloneRoutesForHistory(snapshot.routes);
      const nextZones = cloneZonesForHistory(snapshot.zoneAssignments);

      drawnLinesRef.current = nextLines.map((line) => ({ ...line }));
      setDrawnLines(drawnLinesRef.current);

      routesRef.current = nextRoutes.map((route) => ({ ...route }));
      setRoutes(routesRef.current);

      zoneAssignmentsRef.current = nextZones.map((zone) => ({ ...zone }));
      setZoneAssignments(zoneAssignmentsRef.current);

      manAssignmentsRef.current = { ...snapshot.manAssignments };
      setManAssignments(manAssignmentsRef.current);

      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_BOARD_STATE",
          drawnLines: nextLines,
          routes: nextRoutes,
          zoneAssignments: nextZones,
          manAssignments: { ...snapshot.manAssignments },
        },
      });

      setSelectedFieldItem(null);
      setSelectedZoneId(null);
      setActiveLineId(null);
      setZoneDraftId(null);
      setZoneDrag(null);

      return current.slice(0, -1);
    });
  }
  function selectFieldItem(item: SelectedFieldItem) {
    setSelectedFieldItem(item);
    if (item?.type === "zone") setSelectedZoneId(item.id);
    else setSelectedZoneId(null);
    setActiveLineId(null);
  }

  function deleteSelectedFieldItem() {
    if (!selectedFieldItem) return;
    pushUndoSnapshot();

    if (selectedFieldItem.type === "drawnLine") {
      const nextLines = drawnLines.filter(
        (line) => line.id !== selectedFieldItem.id,
      );

      setDrawnLines(nextLines);

      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_DRAWN_LINES",
          drawnLines: nextLines,
        },
      });
    }

    if (selectedFieldItem.type === "route") {
      setRoutes((current) =>
        current.filter((route) => route.playerId !== selectedFieldItem.id),
      );
    }

    if (selectedFieldItem.type === "zone") {
      const nextZones = zoneAssignmentsRef.current.filter(
        (zone) => zone.id !== selectedFieldItem.id,
      );

      applyZoneAssignmentsLocally(nextZones);
      broadcastZoneAssignments(nextZones);

      setSelectedZoneId(null);
      setSelectedFieldItem(null);
      setZoneDraftId(null);
      setZoneDrag(null);
    }
    if (selectedFieldItem.type === "man") {
      const nextAssignments = { ...manAssignments };

      delete nextAssignments[selectedFieldItem.id];

      setManAssignments(nextAssignments);

      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_MAN_ASSIGNMENTS",
          manAssignments: nextAssignments,
        },
      });
      setSelectedFieldItem(null);
    }
  }
  function clearActiveTool() {
    setTool("Select");
    setActiveLineId(null);
    setDraggingId(null);
    setDraggingSide(null);
    setSelectedFieldItem(null);
  }

  function toggleMoveTool() {
    setTool((current) => (current === "Move" ? "Select" : "Move"));
    setActiveLineId(null);
  }

  function toggleDrawTool(style: DrawLineStyle) {
    setTool((current) =>
      current === "Draw" && drawingStyle === style ? "Select" : "Draw",
    );
    setDrawingStyle(style);
    setActiveLineId(null);
  }

  function toggleDrawMode(mode: DrawLineMode) {
    setTool("Draw");
    setDrawingMode(mode);
    setActiveLineId(null);
  }

  function toggleZoneTool() {
    setTool((current) => (current === "Zone" ? "Select" : "Zone"));
    setActiveLineId(null);
    if (selectedSide !== "defense") {
      setSelectedSide("defense");
      const firstDefender = defensePlayers[0];
      if (firstDefender) setSelectedPlayerId(firstDefender.id);
    }
  }

  function toggleManTool() {
    setTool((current) => (current === "Man" ? "Select" : "Man"));
    setActiveLineId(null);
  }

  function fieldCursor() {
    if (tool === "Draw") return "crosshair";
    if (tool === "Zone") return "cell";
    if (tool === "Man") return "copy";
    if (tool === "Move") return draggingId ? "grabbing" : "grab";
    return "default";
  }
  function clampCoverageX(x: number, min = 10, max = 90) {
    return Math.max(min, Math.min(max, x));
  }

  function eligibleOffensivePlayers() {
    return offensePlayers
      .filter(
        (player) =>
          player.side === "offense" &&
          !OL_IDS.includes(player.id) &&
          player.id !== "qb",
      )
      .slice()
      .sort((a, b) => a.x - b.x);
  }

  function offensiveFormationTargets() {
    const eligible = eligibleOffensivePlayers();
    const left = eligible.filter((player) => player.x < 50);
    const right = eligible.filter((player) => player.x >= 50);
    const allXs = eligible.map((player) => player.x).sort((a, b) => a - b);
    const leftWide = left[0]?.x ?? 16;
    const leftInside = left[left.length - 1]?.x ?? 40;
    const rightInside = right[0]?.x ?? 60;
    const rightWide = right[right.length - 1]?.x ?? 84;
    const strength: "left" | "right" | "balanced" =
      left.length > right.length
        ? "left"
        : right.length > left.length
          ? "right"
          : "balanced";
    const isTripsLeft = left.length >= 3;
    const isTripsRight = right.length >= 3;

    return {
      eligible,
      left,
      right,
      allXs,
      strength,
      isTripsLeft,
      isTripsRight,
      leftWide: clampCoverageX(leftWide, 10, 36),
      leftInside: clampCoverageX(leftInside, 26, 48),
      rightInside: clampCoverageX(rightInside, 52, 74),
      rightWide: clampCoverageX(rightWide, 64, 90),
      weakFlatX: clampCoverageX(
        strength === "right" ? leftWide : rightWide,
        12,
        88,
      ),
      strongFlatX: clampCoverageX(
        strength === "left" ? leftWide : rightWide,
        12,
        88,
      ),
      leftFlat: clampCoverageX(leftWide, 12, 30),
      rightFlat: clampCoverageX(rightWide, 70, 88),
      leftCurl: clampCoverageX(
        left.length >= 2 ? (leftInside + 50) / 2 : 38,
        32,
        46,
      ),
      rightCurl: clampCoverageX(
        right.length >= 2 ? (rightInside + 50) / 2 : 62,
        54,
        68,
      ),
      leftSeam: clampCoverageX(left.length >= 2 ? leftInside : 40, 36, 47),
      rightSeam: clampCoverageX(right.length >= 2 ? rightInside : 60, 53, 64),
    };
  }

  function defenderLabel(player: Player) {
    return player.position.toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function isCoverageEligibleDefender(player: Player) {
    const label = defenderLabel(player);
    const isDownLineman =
      player.onLOS ||
      ["DE", "DT", "NT", "N", "NOSE"].some(
        (tag) => label === tag || label.includes(tag),
      );
    return player.side === "defense" && !isDownLineman;
  }

  function labelMatches(player: Player, labels: string[]) {
    const position = defenderLabel(player);
    return labels.some((label) => {
      const clean = label.toUpperCase().replace(/[^A-Z0-9]/g, "");
      return position === clean || position.includes(clean);
    });
  }

  function coverageDepthScore(player: Player, targetYards = LOS_YARDS - 8) {
    return Math.abs(player.yardsFromGoal - targetYards) * 0.35;
  }

  function pickDefenderForCoverage(
    labels: string[],
    targetX: number,
    usedIds: Set<string>,
    side?: "left" | "right" | "middle",
    targetYards = LOS_YARDS - 8,
  ) {
    const available = defensePlayers.filter(
      (player) => isCoverageEligibleDefender(player) && !usedIds.has(player.id),
    );
    const sideFiltered =
      side === "left"
        ? available.filter((player) => player.x <= 54)
        : side === "right"
          ? available.filter((player) => player.x >= 46)
          : side === "middle"
            ? available.filter((player) => player.x >= 30 && player.x <= 72)
            : available;

    const matching = sideFiltered.filter((player) =>
      labelMatches(player, labels),
    );
    const pool =
      matching.length > 0
        ? matching
        : sideFiltered.length > 0
          ? sideFiltered
          : available;
    const selected = pool.slice().sort((a, b) => {
      const aRoleBonus = labelMatches(a, labels) ? -9 : 0;
      const bRoleBonus = labelMatches(b, labels) ? -9 : 0;
      const aScore =
        Math.abs(a.x - targetX) +
        coverageDepthScore(a, targetYards) +
        aRoleBonus;
      const bScore =
        Math.abs(b.x - targetX) +
        coverageDepthScore(b, targetYards) +
        bRoleBonus;
      return aScore - bScore;
    })[0];

    if (selected) usedIds.add(selected.id);
    return selected;
  }

  function findDeepCorner(side: "left" | "right", usedIds: Set<string>) {
    return pickDefenderForCoverage(
      ["CB", "C"],
      side === "left" ? 18 : 82,
      usedIds,
      side,
      LOS_YARDS - 12,
    );
  }

  function findFreeSafety(usedIds: Set<string>, targetX = 50) {
    return pickDefenderForCoverage(
      ["FS", "F", "S"],
      targetX,
      usedIds,
      "middle",
      LOS_YARDS - 13,
    );
  }

  function findStrongSafety(
    usedIds: Set<string>,
    targetX = 60,
    side?: "left" | "right",
  ) {
    return pickDefenderForCoverage(
      ["SS", "ROV", "ROVER", "S"],
      targetX,
      usedIds,
      side ?? (targetX < 50 ? "left" : "right"),
      LOS_YARDS - 11,
    );
  }

  function findNickelOrApex(
    side: "left" | "right",
    usedIds: Set<string>,
    targetX: number,
  ) {
    return pickDefenderForCoverage(
      ["NICK", "NB", "STAR", "APEX", "OLB", "SAM", "WILL", "S", "W", "M"],
      targetX,
      usedIds,
      side,
      LOS_YARDS - 6,
    );
  }

  function findLinebacker(
    labels: string[],
    targetX: number,
    usedIds: Set<string>,
    side?: "left" | "right" | "middle",
  ) {
    return pickDefenderForCoverage(
      labels,
      targetX,
      usedIds,
      side,
      LOS_YARDS - 5.5,
    );
  }

  function deepCoverageTargets() {
    const targets = offensiveFormationTargets();
    const tripsBump = targets.isTripsLeft ? -4 : targets.isTripsRight ? 4 : 0;

    return {
      ...targets,
      // Deep zones are field-structure landmarks first, then nudged slightly by formation strength.
      c3Left: clampCoverageX(20 + Math.min(0, tripsBump), 16, 28),
      c3Middle: clampCoverageX(50 + tripsBump, 43, 57),
      c3Right: clampCoverageX(80 + Math.max(0, tripsBump), 72, 84),
      q1: clampCoverageX(
        targets.leftWide <= 18 ? 18 : (12 + targets.leftWide) / 2,
        14,
        27,
      ),
      q2: clampCoverageX(
        targets.left.length >= 2 ? targets.leftInside : 40,
        34,
        47,
      ),
      q3: clampCoverageX(
        targets.right.length >= 2 ? targets.rightInside : 60,
        53,
        66,
      ),
      q4: clampCoverageX(
        targets.rightWide >= 82 ? 82 : (88 + targets.rightWide) / 2,
        73,
        86,
      ),
    };
  }

  function offensiveThreatsBySide(side: "left" | "right") {
    const eligible = eligibleOffensivePlayers();
    const sidePlayers =
      side === "left"
        ? eligible.filter((player) => player.x < 50).sort((a, b) => a.x - b.x)
        : eligible.filter((player) => player.x >= 50).sort((a, b) => b.x - a.x);

    return sidePlayers.map((player, index) => ({
      player,
      number: index + 1,
      x: player.x,
      label: `#${index + 1}`,
    }));
  }

  function threatX(side: "left" | "right", number: number, fallback: number) {
    const threat = offensiveThreatsBySide(side).find(
      (item) => item.number === number,
    );
    return clampCoverageX(
      threat?.x ?? fallback,
      side === "left" ? 8 : 50,
      side === "left" ? 50 : 92,
    );
  }

  function patternMatchTargets() {
    const base = offensiveFormationTargets();
    const leftThreats = offensiveThreatsBySide("left");
    const rightThreats = offensiveThreatsBySide("right");
    const tripsSide: "left" | "right" | null =
      leftThreats.length >= 3
        ? "left"
        : rightThreats.length >= 3
          ? "right"
          : null;
    const strength: "left" | "right" =
      base.strength === "balanced"
        ? rightThreats.length >= leftThreats.length
          ? "right"
          : "left"
        : base.strength;
    const weakSide: "left" | "right" = strength === "right" ? "left" : "right";

    return {
      ...base,
      leftThreats,
      rightThreats,
      tripsSide,
      strength,
      weakSide,
      left1: threatX("left", 1, base.leftWide),
      left2: threatX("left", 2, base.leftInside),
      left3: threatX("left", 3, 42),
      right1: threatX("right", 1, base.rightWide),
      right2: threatX("right", 2, base.rightInside),
      right3: threatX("right", 3, 58),
    };
  }

  function sideQuarterX(side: "left" | "right", number: 1 | 2) {
    const targets = patternMatchTargets();
    if (side === "left" && number === 1)
      return clampCoverageX((targets.left1 + 8) / 2, 14, 28);
    if (side === "left" && number === 2)
      return clampCoverageX(targets.left2, 34, 47);
    if (side === "right" && number === 2)
      return clampCoverageX(targets.right2, 53, 66);
    return clampCoverageX((targets.right1 + 92) / 2, 72, 86);
  }

  function matchLabel(side: "left" | "right", label: string) {
    return `${side === "left" ? "L" : "R"} ${label}`;
  }

  function buildSmartCoverageBubbles(
    coverage: DefensiveCoveragePreset,
  ): ZoneCoverageBubble[] {
    if (!showCoverageOverlay) return [];

    const targets = offensiveFormationTargets();
    const deepTargets = deepCoverageTargets();
    const usedIds = new Set<string>();
    const deep = LOS_YARDS - 16;
    const quarterDeep = LOS_YARDS - 15.5;
    const halfDeep = LOS_YARDS - 16;
    const curl = LOS_YARDS - 8.25;
    const flat = LOS_YARDS - 5.25;
    const hook = LOS_YARDS - 7.25;
    const strongSide =
      targets.strength === "balanced"
        ? targets.right.length >= targets.left.length
          ? "right"
          : "left"
        : targets.strength;
    const weakSide = strongSide === "right" ? "left" : "right";
    const frontIsFourThree =
      selectedDefenseFront === "4-3 Over" ||
      selectedDefenseFront === "4-3 Under";
    const frontIsThreeFive = selectedDefenseFront === "3-5";
    const frontIsSub =
      selectedDefenseFront === "Nickel" ||
      selectedDefenseFront === "Dime" ||
      selectedDefenseFront === "4-2-5";

    const makeZone = (
      id: string,
      owner: Player | undefined,
      label: string,
      x: number,
      yardsFromGoal: number,
      width: number,
      height: number,
    ) =>
      zoneBubble(
        id,
        owner?.position ?? "DEF",
        label,
        clampCoverageX(x),
        yardsFromGoal,
        width,
        height,
        owner?.id,
      );

    const pm = patternMatchTargets();
    const matchDeep = LOS_YARDS - 16.25;
    const matchSeam = LOS_YARDS - 11.5;
    const matchFlat = LOS_YARDS - 5.5;
    const matchHook = LOS_YARDS - 8.25;

    const leftCB = () => findDeepCorner("left", usedIds);
    const rightCB = () => findDeepCorner("right", usedIds);
    const fs = (x = 50) => findFreeSafety(usedIds, x);
    const ss = (x = 60, side?: "left" | "right") =>
      findStrongSafety(usedIds, x, side);
    const sam = () =>
      findLinebacker(["SAM", "S", "OLB"], targets.leftCurl, usedIds, "left");
    const will = () =>
      findLinebacker(["WILL", "W", "OLB"], targets.rightCurl, usedIds, "right");
    const mike = () =>
      findLinebacker(["MIKE", "M", "MLB", "LB", "ILB"], 50, usedIds, "middle");
    const leftApex = () =>
      frontIsSub
        ? findNickelOrApex("left", usedIds, targets.leftFlat)
        : findLinebacker(
            ["SAM", "S", "WILL", "W", "OLB", "SS"],
            targets.leftFlat,
            usedIds,
            "left",
          );
    const rightApex = () =>
      frontIsSub
        ? findNickelOrApex("right", usedIds, targets.rightFlat)
        : findLinebacker(
            ["WILL", "W", "SAM", "S", "OLB", "SS"],
            targets.rightFlat,
            usedIds,
            "right",
          );

    if (coverage === "Quarters Match") {
      // Pattern-match quarters: CBs MEG #1, safeties read #2 vertical, apex players relate to #2/#3.
      // Trips gets a weak-safety poach tag instead of forcing static quarter bubbles.
      const leftSafety =
        fs(sideQuarterX("left", 2)) ?? ss(sideQuarterX("left", 2), "left");
      const rightSafety =
        ss(sideQuarterX("right", 2), "right") ?? fs(sideQuarterX("right", 2));
      const leftApexOwner = leftApex();
      const rightApexOwner = rightApex();
      const middleOwner = mike();

      if (pm.tripsSide === "left") {
        return [
          makeZone(
            "qm-l-cb",
            leftCB(),
            matchLabel("left", "CB MEG #1"),
            sideQuarterX("left", 1),
            matchDeep,
            20,
            16,
          ),
          makeZone(
            "qm-l-safety",
            leftSafety,
            matchLabel("left", "SAFETY READ #2"),
            sideQuarterX("left", 2),
            matchDeep,
            22,
            16,
          ),
          makeZone(
            "qm-l-apex",
            leftApexOwner,
            matchLabel("left", "APEX MATCH #2 OUT"),
            pm.left2,
            matchFlat,
            17,
            9,
          ),
          makeZone(
            "qm-l-mike",
            middleOwner,
            "MIKE WALL #3",
            clampCoverageX(pm.left3, 40, 52),
            matchHook,
            16,
            9,
          ),
          makeZone(
            "qm-r-safety",
            rightSafety,
            matchLabel("right", "POACH #3"),
            clampCoverageX(pm.left3 + 8, 48, 62),
            matchDeep,
            22,
            16,
          ),
          makeZone(
            "qm-r-cb",
            rightCB(),
            matchLabel("right", "CB MEG #1"),
            sideQuarterX("right", 1),
            matchDeep,
            20,
            16,
          ),
          makeZone(
            "qm-r-apex",
            rightApexOwner,
            matchLabel("right", "WEAK HOOK"),
            pm.right2,
            matchHook,
            16,
            9,
          ),
        ];
      }

      if (pm.tripsSide === "right") {
        return [
          makeZone(
            "qm-l-cb",
            leftCB(),
            matchLabel("left", "CB MEG #1"),
            sideQuarterX("left", 1),
            matchDeep,
            20,
            16,
          ),
          makeZone(
            "qm-l-safety",
            leftSafety,
            matchLabel("left", "POACH #3"),
            clampCoverageX(pm.right3 - 8, 38, 52),
            matchDeep,
            22,
            16,
          ),
          makeZone(
            "qm-l-apex",
            leftApexOwner,
            matchLabel("left", "WEAK HOOK"),
            pm.left2,
            matchHook,
            16,
            9,
          ),
          makeZone(
            "qm-r-safety",
            rightSafety,
            matchLabel("right", "SAFETY READ #2"),
            sideQuarterX("right", 2),
            matchDeep,
            22,
            16,
          ),
          makeZone(
            "qm-r-cb",
            rightCB(),
            matchLabel("right", "CB MEG #1"),
            sideQuarterX("right", 1),
            matchDeep,
            20,
            16,
          ),
          makeZone(
            "qm-r-apex",
            rightApexOwner,
            matchLabel("right", "APEX MATCH #2 OUT"),
            pm.right2,
            matchFlat,
            17,
            9,
          ),
          makeZone(
            "qm-mike",
            middleOwner,
            "MIKE WALL #3",
            clampCoverageX(pm.right3, 48, 60),
            matchHook,
            16,
            9,
          ),
        ];
      }

      return [
        makeZone(
          "qm-l-cb",
          leftCB(),
          matchLabel("left", "CB MEG #1"),
          sideQuarterX("left", 1),
          matchDeep,
          20,
          16,
        ),
        makeZone(
          "qm-l-safety",
          leftSafety,
          matchLabel("left", "SAFETY READ #2"),
          sideQuarterX("left", 2),
          matchDeep,
          22,
          16,
        ),
        makeZone(
          "qm-l-apex",
          leftApexOwner,
          matchLabel("left", "APEX #2 FLAT"),
          pm.left2,
          matchFlat,
          17,
          9,
        ),
        makeZone("qm-mike", middleOwner, "MIKE WALL #3", 50, matchHook, 16, 9),
        makeZone(
          "qm-r-apex",
          rightApexOwner,
          matchLabel("right", "APEX #2 FLAT"),
          pm.right2,
          matchFlat,
          17,
          9,
        ),
        makeZone(
          "qm-r-safety",
          rightSafety,
          matchLabel("right", "SAFETY READ #2"),
          sideQuarterX("right", 2),
          matchDeep,
          22,
          16,
        ),
        makeZone(
          "qm-r-cb",
          rightCB(),
          matchLabel("right", "CB MEG #1"),
          sideQuarterX("right", 1),
          matchDeep,
          20,
          16,
        ),
      ];
    }

    if (coverage === "Palms") {
      // Palms / 2-read: corner and safety read #2. If #2 goes out, corner traps flat and safety carries over top.
      const leftSafety = fs(pm.left2) ?? ss(pm.left2, "left");
      const rightSafety = ss(pm.right2, "right") ?? fs(pm.right2);
      return [
        makeZone(
          "palms-l-cb",
          leftCB(),
          matchLabel("left", "CB TRAP #1/#2 OUT"),
          clampCoverageX(pm.left1, 12, 26),
          matchFlat,
          18,
          9,
        ),
        makeZone(
          "palms-l-safety",
          leftSafety,
          matchLabel("left", "SAFETY OVER #2"),
          sideQuarterX("left", 2),
          matchDeep,
          24,
          16,
        ),
        makeZone(
          "palms-l-apex",
          leftApex(),
          matchLabel("left", "APEX WALL #2"),
          pm.left2,
          matchHook,
          17,
          9,
        ),
        makeZone("palms-mike", mike(), "MIKE LOW HOLE", 50, matchHook, 15, 9),
        makeZone(
          "palms-r-apex",
          rightApex(),
          matchLabel("right", "APEX WALL #2"),
          pm.right2,
          matchHook,
          17,
          9,
        ),
        makeZone(
          "palms-r-safety",
          rightSafety,
          matchLabel("right", "SAFETY OVER #2"),
          sideQuarterX("right", 2),
          matchDeep,
          24,
          16,
        ),
        makeZone(
          "palms-r-cb",
          rightCB(),
          matchLabel("right", "CB TRAP #1/#2 OUT"),
          clampCoverageX(pm.right1, 74, 88),
          matchFlat,
          18,
          9,
        ),
      ];
    }

    if (coverage === "Cover 3 Match" || coverage === "Rip/Liz Match") {
      // Match 3: still 3 deep, but seams and #3 are matched instead of spot-dropped.
      const rotateSide = coverage === "Rip/Liz Match" ? pm.strength : null;
      const seamLeftOwner =
        rotateSide === "left"
          ? (ss(pm.left2, "left") ?? leftApex())
          : leftApex();
      const seamRightOwner =
        rotateSide === "right"
          ? (ss(pm.right2, "right") ?? rightApex())
          : rightApex();
      const weakHookOwner =
        pm.weakSide === "left"
          ? findLinebacker(
              ["WILL", "W", "OLB", "LB"],
              pm.left2,
              usedIds,
              "left",
            )
          : findLinebacker(
              ["SAM", "S", "OLB", "LB"],
              pm.right2,
              usedIds,
              "right",
            );
      return [
        makeZone(
          "c3m-l-third",
          leftCB(),
          "CB DEEP 1/3",
          deepTargets.c3Left,
          deep,
          29,
          18,
        ),
        makeZone(
          "c3m-post",
          fs(deepTargets.c3Middle),
          coverage === "Rip/Liz Match" ? "POST SAFETY RIP/LIZ" : "POST SAFETY",
          deepTargets.c3Middle,
          deep,
          34,
          18,
        ),
        makeZone(
          "c3m-r-third",
          rightCB(),
          "CB DEEP 1/3",
          deepTargets.c3Right,
          deep,
          29,
          18,
        ),
        makeZone(
          "c3m-l-seam",
          seamLeftOwner,
          matchLabel("left", "SEAM MATCH #2"),
          pm.left2,
          matchSeam,
          17,
          10,
        ),
        makeZone(
          "c3m-mike",
          mike(),
          pm.tripsSide ? "MIKE WALL #3" : "MIKE MATCH #3",
          pm.tripsSide === "left"
            ? clampCoverageX(pm.left3, 40, 54)
            : pm.tripsSide === "right"
              ? clampCoverageX(pm.right3, 46, 60)
              : 50,
          matchHook,
          16,
          9,
        ),
        makeZone(
          "c3m-r-seam",
          seamRightOwner,
          matchLabel("right", "SEAM MATCH #2"),
          pm.right2,
          matchSeam,
          17,
          10,
        ),
        makeZone(
          "c3m-l-flat",
          pm.weakSide === "left" ? weakHookOwner : leftApex(),
          matchLabel("left", "FLAT / OUT #2"),
          pm.left1,
          matchFlat,
          17,
          9,
        ),
        makeZone(
          "c3m-r-flat",
          pm.weakSide === "right" ? weakHookOwner : rightApex(),
          matchLabel("right", "FLAT / OUT #2"),
          pm.right1,
          matchFlat,
          17,
          9,
        ),
      ];
    }

    if (coverage === "Cover 2") {
      // True 2-high: safeties own halves, corners are force/flat, backers own hooks.
      const leftSafety = fs(34) ?? ss(34, "left");
      const rightSafety = ss(66, "right") ?? fs(66);
      return [
        makeZone(
          "cov2-left-half",
          leftSafety,
          "DEEP 1/2",
          targets.isTripsLeft ? 34 : 30,
          halfDeep,
          targets.isTripsLeft ? 44 : 38,
          18,
        ),
        makeZone(
          "cov2-right-half",
          rightSafety,
          "DEEP 1/2",
          targets.isTripsRight ? 66 : 70,
          halfDeep,
          targets.isTripsRight ? 44 : 38,
          18,
        ),
        makeZone(
          "cov2-left-flat",
          leftCB(),
          "CLOUD/FLAT",
          targets.leftFlat,
          flat,
          17,
          9.5,
        ),
        makeZone(
          "cov2-right-flat",
          rightCB(),
          "CLOUD/FLAT",
          targets.rightFlat,
          flat,
          17,
          9.5,
        ),
        makeZone(
          "cov2-left-hook",
          sam() ?? leftApex(),
          "HOOK/CURL",
          targets.leftCurl,
          curl,
          17,
          10,
        ),
        makeZone("cov2-mid-hook", mike(), "MID HOOK", 50, hook, 15, 9),
        makeZone(
          "cov2-right-hook",
          will() ?? rightApex(),
          "HOOK/CURL",
          targets.rightCurl,
          curl,
          17,
          10,
        ),
      ];
    }

    if (coverage === "Cover 3") {
      // True spot-drop Cover 3: corners + post safety own deep thirds.
      // Underneath is force/flat + curl/hook + middle hook. 4-3 gets Sam/Mike/Will structure.
      const leftFlatOwner = frontIsFourThree ? sam() : leftApex();
      const rightFlatOwner = frontIsFourThree ? will() : rightApex();
      const middleOwner = mike();
      const strongCurlX =
        strongSide === "left" ? targets.leftSeam : targets.rightSeam;
      const weakCurlX =
        weakSide === "left" ? targets.leftCurl : targets.rightCurl;
      const strongCurlOwner =
        strongSide === "left"
          ? (ss(strongCurlX, "left") ?? leftApex())
          : (ss(strongCurlX, "right") ?? rightApex());
      const weakCurlOwner =
        weakSide === "left"
          ? findLinebacker(
              ["WILL", "W", "OLB", "LB"],
              weakCurlX,
              usedIds,
              "left",
            )
          : findLinebacker(
              ["SAM", "S", "OLB", "LB"],
              weakCurlX,
              usedIds,
              "right",
            );

      const zones = [
        makeZone(
          "cov3-left-third",
          leftCB(),
          "DEEP 1/3",
          deepTargets.c3Left,
          deep,
          29,
          18,
        ),
        makeZone(
          "cov3-middle-third",
          fs(deepTargets.c3Middle),
          "POST 1/3",
          deepTargets.c3Middle,
          deep,
          34,
          18,
        ),
        makeZone(
          "cov3-right-third",
          rightCB(),
          "DEEP 1/3",
          deepTargets.c3Right,
          deep,
          29,
          18,
        ),
        makeZone(
          "cov3-left-flat",
          leftFlatOwner,
          strongSide === "left" ? "STRONG FLAT" : "WEAK FLAT",
          targets.leftFlat,
          flat,
          16.5,
          9.5,
        ),
        makeZone(
          "cov3-left-curl",
          strongSide === "left" ? strongCurlOwner : weakCurlOwner,
          targets.isTripsLeft ? "SEAM/CURL" : "CURL/HASH",
          targets.leftCurl,
          curl,
          17,
          10,
        ),
        makeZone("cov3-mid-hook", middleOwner, "MID HOOK", 50, hook, 15, 9),
        makeZone(
          "cov3-right-curl",
          strongSide === "right" ? strongCurlOwner : weakCurlOwner,
          targets.isTripsRight ? "SEAM/CURL" : "CURL/HASH",
          targets.rightCurl,
          curl,
          17,
          10,
        ),
        makeZone(
          "cov3-right-flat",
          rightFlatOwner,
          strongSide === "right" ? "STRONG FLAT" : "WEAK FLAT",
          targets.rightFlat,
          flat,
          16.5,
          9.5,
        ),
      ];

      // 3-5 has five second-level defenders; show the extra overhang as an honest seam/apex zone.
      if (frontIsThreeFive) {
        const extraApex =
          strongSide === "left"
            ? pickDefenderForCoverage(
                ["OLB", "ILB", "LB"],
                targets.leftSeam,
                usedIds,
                "left",
              )
            : pickDefenderForCoverage(
                ["OLB", "ILB", "LB"],
                targets.rightSeam,
                usedIds,
                "right",
              );
        zones.push(
          makeZone(
            "cov3-extra-apex",
            extraApex,
            "MATCH SEAM",
            strongSide === "left" ? targets.leftSeam : targets.rightSeam,
            LOS_YARDS - 9.5,
            15,
            10,
          ),
        );
      }

      return zones;
    }

    if (coverage === "Cover 4") {
      // Quarters: CBs own outside quarters, safeties own inside quarters.
      // Underneath defenders relate to No. 2/No. 3, so the bubbles are tied to the formation distribution.
      const leftSafety = fs(deepTargets.q2) ?? ss(deepTargets.q2, "left");
      const rightSafety = ss(deepTargets.q3, "right") ?? fs(deepTargets.q3);
      const leftFlatOwner = leftApex();
      const rightFlatOwner = rightApex();
      const middleOwner = mike();

      return [
        makeZone(
          "cov4-q1",
          leftCB(),
          "OUTSIDE 1/4",
          deepTargets.q1,
          quarterDeep,
          21,
          17,
        ),
        makeZone(
          "cov4-q2",
          leftSafety,
          targets.left.length >= 2 ? "READ #2 / 1/4" : "INSIDE 1/4",
          deepTargets.q2,
          quarterDeep,
          22,
          17,
        ),
        makeZone(
          "cov4-q3",
          rightSafety,
          targets.right.length >= 2 ? "READ #2 / 1/4" : "INSIDE 1/4",
          deepTargets.q3,
          quarterDeep,
          22,
          17,
        ),
        makeZone(
          "cov4-q4",
          rightCB(),
          "OUTSIDE 1/4",
          deepTargets.q4,
          quarterDeep,
          21,
          17,
        ),
        makeZone(
          "cov4-flat-l",
          leftFlatOwner,
          targets.left.length >= 2 ? "APEX #2" : "FLAT",
          targets.leftFlat,
          flat,
          17,
          9.5,
        ),
        makeZone(
          "cov4-hook-l",
          frontIsFourThree
            ? sam()
            : findLinebacker(
                ["ILB", "LB", "OLB", "S", "W"],
                targets.leftCurl,
                usedIds,
                "left",
              ),
          "HOOK/CURL",
          targets.leftCurl,
          curl,
          16,
          9.5,
        ),
        makeZone("cov4-mid-hook", middleOwner, "MID HOOK", 50, hook, 15, 9),
        makeZone(
          "cov4-hook-r",
          frontIsFourThree
            ? will()
            : findLinebacker(
                ["ILB", "LB", "OLB", "M", "S"],
                targets.rightCurl,
                usedIds,
                "right",
              ),
          "HOOK/CURL",
          targets.rightCurl,
          curl,
          16,
          9.5,
        ),
        makeZone(
          "cov4-flat-r",
          rightFlatOwner,
          targets.right.length >= 2 ? "APEX #2" : "FLAT",
          targets.rightFlat,
          flat,
          17,
          9.5,
        ),
      ];
    }

    if (coverage === "Cover 1" || coverage === "Man Free") {
      return [
        makeZone(
          "cov1-free",
          fs(50),
          "FREE / POST",
          50,
          LOS_YARDS - 16,
          34,
          17,
        ),
      ];
    }

    return [];
  }

  const showManCoverageTools = true;
  const coverageBubbles = useMemo<ZoneCoverageBubble[]>(() => [], []);
  const coverageAssignments = useMemo<string[]>(() => [], []);

  // Defensive focus keeps the field artwork/orientation normal, moves the LOS
  // to the 10-yard line, and mirrors only the PLAYER/ROUTE coordinates around
  // that LOS so defensive coaches see defense on the bottom without rotating
  // or stretching the field itself.
  const effectiveKickSpot =
    fieldTemplate === "highschool" &&
    (footballTeamSize === "8man" ||
      footballTeamSize === "6man" ||
      (footballTeamSize === "9man" && nineManFieldLength === "80"))
      ? 40
      : kickoffRule.kickSpot;

  const activeLosYards =
    coachFocus === "defense"
      ? 10
      : specialTeamsUsesExpandedField
        ? effectiveKickSpot
        : LOS_YARDS;
  const isDefensiveFocusView = coachFocus === "defense";
  const losYardOffset = activeLosYards - LOS_YARDS;
  const clampPlayableYards = (yards: number) =>
    Math.max(
      0,
      Math.min(specialTeamsUsesExpandedField ? specialTeamsPlayableYards : 50, yards),
    );

  function displayYardsFromCanonical(canonicalYards: number) {
    if (specialTeamsUsesExpandedField) {
      return clampPlayableYards(canonicalYards);
    }

    return clampPlayableYards(
      isDefensiveFocusView
        ? activeLosYards - (canonicalYards - LOS_YARDS)
        : canonicalYards + losYardOffset,
    );
  }

  function canonicalYardsFromDisplay(displayYards: number) {
    if (specialTeamsUsesExpandedField) {
      return clampPlayableYards(displayYards);
    }

    return clampPlayableYards(
      isDefensiveFocusView
        ? LOS_YARDS + (activeLosYards - displayYards)
        : displayYards - losYardOffset,
    );
  }

  const specialTeamsFieldYFromYards = (yards: number) => {
    if (specialTeamsUsesHighSchoolFocusedKickoff) {
      const focusedMaxYards =
        specialTeamsPlayableYards === 80 ? 60 : 70;
      const focusedVisibleYards = focusedMaxYards + 10;
      const endZonePct = (10 / focusedVisibleYards) * 100;
      const playablePct = (focusedMaxYards / focusedVisibleYards) * 100;
      const safe = Math.max(0, Math.min(focusedMaxYards, yards));
      return endZonePct + (safe / focusedMaxYards) * playablePct;
    }

    const endZonePct = (10 / specialTeamsVisibleYards) * 100;
    const playablePct =
      (specialTeamsPlayableYards / specialTeamsVisibleYards) * 100;
    const safe = Math.max(0, Math.min(specialTeamsPlayableYards, yards));
    return endZonePct + (safe / specialTeamsPlayableYards) * playablePct;
  };

  const specialTeamsYardsFromPercentY = (percentY: number) => {
    if (specialTeamsUsesHighSchoolFocusedKickoff) {
      const focusedMaxYards =
        specialTeamsPlayableYards === 80 ? 60 : 70;
      const focusedVisibleYards = focusedMaxYards + 10;
      const endZonePct = (10 / focusedVisibleYards) * 100;
      const playablePct = (focusedMaxYards / focusedVisibleYards) * 100;
      const playableY = Math.max(
        endZonePct,
        Math.min(endZonePct + playablePct, percentY),
      );
      return ((playableY - endZonePct) / playablePct) * focusedMaxYards;
    }

    const endZonePct = (10 / specialTeamsVisibleYards) * 100;
    const playablePct =
      (specialTeamsPlayableYards / specialTeamsVisibleYards) * 100;
    const playableY = Math.max(
      endZonePct,
      Math.min(endZonePct + playablePct, percentY),
    );
    return (
      ((playableY - endZonePct) / playablePct) *
      specialTeamsPlayableYards
    );
  };

  const fieldDisplayYFromYards = (yardsFromGoal: number) =>
    specialTeamsUsesExpandedField
      ? specialTeamsFieldYFromYards(
          displayYardsFromCanonical(yardsFromGoal),
        )
      : fieldYFromYards(displayYardsFromCanonical(yardsFromGoal));

  const displayPoint = (point: FieldPoint): FieldPoint => {
    if (specialTeamsUsesExpandedField) {
      return {
        ...point,
        y: specialTeamsFieldYFromYards(
          displayYardsFromCanonical(
            specialTeamsYardsFromPercentY(point.y),
          ),
        ),
      };
    }

    return {
      ...point,
      y: fieldYFromYards(
        displayYardsFromCanonical(yardsFromPercentY(point.y)),
      ),
    };
  };

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        clearActiveTool();
        setShowCoverageOverlay(false);
        setShowPressureOverlay(false);
        setDrawnLines((current) => removeDefensivePackageLines(current));
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (!fieldFullscreen) {
      setShowFullscreenQuickToolbar(false);
      setShowFullscreenPlayerPanel(false);
      setShowFullscreenPlayerDetails(false);
      setShowFullscreenToolsPanel(false);
    }
  }, [fieldFullscreen]);

  useEffect(() => {
    function handleFullscreenChange() {
      const isActuallyFullscreen = !!document.fullscreenElement;
      setFieldFullscreen(isActuallyFullscreen);

      if (!isActuallyFullscreen) {
        setShowFullscreenQuickToolbar(false);
        setShowFullscreenPlayerPanel(false);
        setShowFullscreenToolsPanel(false);
      }
    }

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;

    if (fieldFullscreen) {
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
      document.body.classList.add("coachboard-field-fullscreen-active");
    } else {
      document.body.classList.remove("coachboard-field-fullscreen-active");
    }

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.classList.remove("coachboard-field-fullscreen-active");
    };
  }, [fieldFullscreen]);

  const playerPanelContent = (
    <>
      <div>
        <div style={panelHeaderStyle}>Player Panel</div>
        <div style={{ fontSize: 22, fontWeight: 900, marginTop: 4 }}>
          {selectedPlayer.position}
        </div>
        <div style={{ color: "#9ca3af", fontSize: 13 }}>
          Edit alignment, responsibilities, and installs.
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 6,
        }}
      >
        <SmallButton
          label="Player"
          active={activePanelTab === "player"}
          onClick={() => setActivePanelTab("player")}
        />
        <SmallButton
          label="Routes"
          active={activePanelTab === "routes"}
          onClick={() => { setShowFullscreenPlayerDetails(false); setActivePanelTab("routes"); }}
        />
        <SmallButton
          label="Forms"
          active={activePanelTab === "formations"}
          onClick={() => { setShowFullscreenPlayerDetails(false); setActivePanelTab("formations"); }}
        />
        <SmallButton
          label="Def"
          active={activePanelTab === "defense"}
          onClick={() => { setShowFullscreenPlayerDetails(false); setActivePanelTab("defense"); }}
        />
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 6,
        }}
      >
        <SmallButton
          label="Plays"
          active={activePanelTab === "plays"}
          onClick={() => { setShowFullscreenPlayerDetails(false); setActivePanelTab("plays"); }}
        />
      </div>

      {activePanelTab === "player" && (
        <>
          <button
            style={{ ...buttonBase, background: "#dc2626", color: "white" }}
            onClick={() => setOffensePlayers((p) => autoSpaceOffensiveLine(p))}
          >
            Auto Space OL
          </button>

          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#9ca3af",
                marginBottom: 8,
              }}
            >
              BALL SPOT
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 6,
              }}
            >
              {(
                [
                  ["leftHash", "Left Hash"],
                  ["middle", "Middle"],
                  ["rightHash", "Right Hash"],
                ] as [BallSpot, string][]
              ).map(([spot, label]) => (
                <button
                  key={spot}
                  style={{
                    ...buttonBase,
                    background: ballSpot === spot ? "#dc2626" : "#111827",
                    color: "white",
                    border:
                      ballSpot === spot
                        ? "1px solid rgba(248,113,113,.85)"
                        : "1px solid rgba(255,255,255,.10)",
                    padding: "9px 7px",
                    fontSize: 11,
                    whiteSpace: "nowrap",
                  }}
                  onClick={() => applyBallSpot(spot)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#9ca3af",
                marginBottom: 8,
              }}
            >
              PLAYER LABEL
            </div>
            <input
              value={selectedPlayer.position}
              onChange={(e) => updateSelectedPlayerLabel(e.target.value)}
              style={{
                width: "100%",
                background: "#090b10",
                border: "1px solid rgba(255,255,255,.12)",
                borderRadius: 16,
                color: "white",
                padding: "12px 14px",
              }}
            />
          </div>
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#9ca3af",
                marginBottom: 8,
              }}
            >
              PLAYER COLOR
            </div>
            <ColorSwatches
              selectedColor={
                selectedPlayer.color ??
                (selectedSide === "defense" ? "#dc2626" : "#f3f4f6")
              }
              onSelect={updateSelectedPlayerColor}
            />
          </div>
          {selectedSide === "defense" && (
            <button
              style={{
                ...buttonBase,
                background: defensiveReadPlayerIds.includes(selectedPlayer.id)
                  ? "linear-gradient(180deg, #a855f7 0%, #6d28d9 100%)"
                  : "#111827",
                color: "white",
              }}
              onClick={() => {
                const nextReadPlayerIds = defensiveReadPlayerIds.includes(
                  selectedPlayer.id,
                )
                  ? defensiveReadPlayerIds.filter(
                      (id) => id !== selectedPlayer.id,
                    )
                  : [...defensiveReadPlayerIds, selectedPlayer.id];

                setDefensiveReadPlayerIds(nextReadPlayerIds);

                realtimeChannelRef.current?.send({
                  type: "broadcast",
                  event: "board-event",
                  payload: {
                    type: "SET_READ_KEY",
                    defensiveReadPlayerIds: nextReadPlayerIds,
                  },
                });
              }}
            >
              {defensiveReadPlayerIds.includes(selectedPlayer.id)
                ? "Read Key Selected"
                : "Mark as Read Key"}
            </button>
          )}
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#9ca3af",
                marginBottom: 8,
              }}
            >
              MODE
            </div>
            <div
              style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}
            >
              <SmallButton
                label="Move"
                active={tool === "Move"}
                onClick={toggleMoveTool}
              />
            </div>
          </div>
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#9ca3af",
                marginBottom: 8,
              }}
            >
              DRAW TOOLS
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: 8,
              }}
            >
              <SmallButton
                label="Solid"
                active={tool === "Draw" && drawingStyle === "solid"}
                onClick={() => toggleDrawTool("solid")}
              />
              <SmallButton
                label="Dotted"
                active={tool === "Draw" && drawingStyle === "dotted"}
                onClick={() => toggleDrawTool("dotted")}
              />
              <SmallButton
                label="Block"
                active={tool === "Draw" && drawingStyle === "block"}
                onClick={() => toggleDrawTool("block")}
              />
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                marginTop: 8,
              }}
            >
              <button
                disabled={undoStack.length === 0}
                style={{
                  ...buttonBase,
                  background: undoStack.length ? "#374151" : "#111827",
                  color: "white",
                  padding: "8px 10px",
                  opacity: undoStack.length ? 1 : 0.45,
                }}
                onClick={undoLastAction}
              >
                Undo
              </button>
              <button
                disabled={!selectedFieldItem}
                style={{
                  ...buttonBase,
                  background: selectedFieldItem ? "#7f1111" : "#111827",
                  color: "white",
                  padding: "8px 10px",
                  opacity: selectedFieldItem ? 1 : 0.45,
                }}
                onClick={deleteSelectedFieldItem}
              >
                Delete
              </button>
            </div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#9ca3af",
                marginTop: 10,
                marginBottom: 8,
              }}
            >
              DRAW FEEL
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
              }}
            >
              <SmallButton
                label="Curve"
                active={tool === "Draw" && drawingMode === "curve"}
                onClick={() => toggleDrawMode("curve")}
              />
              <SmallButton
                label="Straight"
                active={tool === "Draw" && drawingMode === "straight"}
                onClick={() => toggleDrawMode("straight")}
              />
            </div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#9ca3af",
                marginTop: 10,
                marginBottom: 8,
              }}
            >
              COVERAGE DRAW
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
              }}
            >
              <SmallButton
                label="Zone Circle"
                active={tool === "Zone"}
                onClick={toggleZoneTool}
              />
              <SmallButton
                label="Man"
                active={tool === "Man"}
                onClick={toggleManTool}
              />
            </div>
            {tool === "Zone" && selectedSide !== "defense" && (
              <div
                style={{
                  color: "#fca5a5",
                  fontSize: 12,
                  lineHeight: 1.4,
                  marginTop: 8,
                }}
              >
                Select a defender first, then click the field to place that
                defender’s zone circle.
              </div>
            )}
            {(tool === "Zone" || selectedZone) && (
              <div
                style={{
                  marginTop: 10,
                  background: "rgba(255,255,255,.045)",
                  border: "1px solid rgba(255,255,255,.10)",
                  borderRadius: 14,
                  padding: 10,
                  display: "grid",
                  gap: 8,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 900,
                      color: "#f87171",
                      letterSpacing: ".08em",
                    }}
                  >
                    ZONE SIZE
                  </div>
                  <div
                    style={{ color: "#d1d5db", fontSize: 12, fontWeight: 800 }}
                  >
                    {selectedZone
                      ? `${selectedZone.radius.toFixed(1)}%`
                      : "Select a zone"}
                  </div>
                </div>
                <input
                  type="range"
                  min={2.5}
                  max={18}
                  step={0.5}
                  disabled={!selectedZone}
                  value={selectedZone?.radius ?? 5.8}
                  onChange={(e) =>
                    updateSelectedZoneRadius(Number(e.target.value))
                  }
                  style={{ width: "100%", opacity: selectedZone ? 1 : 0.45 }}
                />
                <div
                  style={{ color: "#9ca3af", fontSize: 11, lineHeight: 1.35 }}
                >
                  Click a zone circle to select it. Use the slider or mouse
                  wheel while selected to resize it. Use Delete Selected below
                  if you want to remove the selected zone.
                </div>
              </div>
            )}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto",
              gap: 8,
              alignItems: "center",
              background: "rgba(255,255,255,.045)",
              border: "1px solid rgba(255,255,255,.10)",
              borderRadius: 14,
              padding: "8px 10px",
            }}
          >
            <div style={{ color: "#d1d5db", fontSize: 12, fontWeight: 800 }}>
              Active Tool:{" "}
              <span
                style={{ color: tool === "Select" ? "#9ca3af" : "#f87171" }}
              >
                {activeToolLabel}
              </span>
            </div>
            <button
              style={{
                ...buttonBase,
                background: "#090b10",
                color: "white",
                padding: "6px 9px",
                fontSize: 12,
              }}
              onClick={clearActiveTool}
            >
              Clear
            </button>
          </div>
          <button
            style={{ ...buttonBase, background: "#7f1111", color: "white" }}
            onClick={() => {
              clearAllBoardMarkup({ broadcast: true, pushUndo: true });
            }}
          >
            Clear Drawings
          </button>
        </>
      )}

      {activePanelTab === "routes" && (
        <>
          {selectedSide !== "offense" ? (
            <div
              style={{
                color: "#d1d5db",
                background: "#090b10",
                borderRadius: 14,
                padding: 12,
              }}
            >
              Select an offensive player to add or edit a route.
            </div>
          ) : (
            <>
              <div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 800,
                    color: "#9ca3af",
                    marginBottom: 8,
                  }}
                >
                  ROUTE TYPE
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(4,1fr)",
                    gap: 8,
                  }}
                >
                  {(
                    [
                      "Go",
                      "Slant",
                      "Out",
                      "In",
                      "Post",
                      "Corner",
                      "Curl",
                      "Comeback",
                    ] as RouteType[]
                  ).map((type) => (
                    <SmallButton
                      key={type}
                      label={type}
                      active={routeType === type}
                      onClick={() => setRouteType(type)}
                    />
                  ))}
                </div>
              </div>
              <div>
                <div
                  style={{ display: "flex", justifyContent: "space-between" }}
                >
                  <span>Break Depth</span>
                  <strong>{breakDepth} yds</strong>
                </div>
                <input
                  type="range"
                  min={1}
                  max={25}
                  value={breakDepth}
                  onChange={(e) => setBreakDepth(Number(e.target.value))}
                  style={{ width: "100%" }}
                />
              </div>
              <div>
                <div
                  style={{ display: "flex", justifyContent: "space-between" }}
                >
                  <span>Finish Depth</span>
                  <strong>{finishDepth} yds</strong>
                </div>
                <input
                  type="range"
                  min={1}
                  max={25}
                  value={finishDepth}
                  onChange={(e) => setFinishDepth(Number(e.target.value))}
                  style={{ width: "100%" }}
                />
              </div>
              <div
                style={{
                  background: "rgba(255,255,255,.045)",
                  border: "1px solid rgba(255,255,255,.10)",
                  borderRadius: 14,
                  padding: "9px 10px",
                  color: "#d1d5db",
                  fontSize: 12,
                  fontWeight: 800,
                  lineHeight: 1.35,
                }}
              >
                Route color follows the selected player&apos;s icon color.
                Change the player color to change this route color.
              </div>
              <button
                style={{ ...buttonBase, background: "#dc2626", color: "white" }}
                onClick={applyRoute}
              >
                Apply Route
              </button>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: 8,
                  marginTop: 2,
                }}
              >
                <button
                  style={{
                    ...buttonBase,
                    background: undoStack.length
                      ? "linear-gradient(180deg, rgba(31,41,55,.92), rgba(12,16,23,.95))"
                      : "rgba(15,23,42,.45)",
                    color: undoStack.length ? "white" : "rgba(255,255,255,.42)",
                    padding: "8px 8px",
                    fontSize: 12,
                    cursor: undoStack.length ? "pointer" : "not-allowed",
                  }}
                  onClick={undoLastAction}
                  disabled={!undoStack.length}
                  title="Undo last route change"
                >
                  Undo
                </button>

                <button
                  style={{
                    ...buttonBase,
                    background:
                      selectedFieldItem?.type === "route"
                        ? "linear-gradient(180deg, #ef4444, #7f1d1d)"
                        : "rgba(127,29,29,.38)",
                    color:
                      selectedFieldItem?.type === "route"
                        ? "white"
                        : "rgba(255,255,255,.45)",
                    padding: "8px 8px",
                    fontSize: 12,
                    cursor:
                      selectedFieldItem?.type === "route"
                        ? "pointer"
                        : "not-allowed",
                  }}
                  onClick={deleteSelectedFieldItem}
                  disabled={selectedFieldItem?.type !== "route"}
                  title="Delete selected route"
                >
                  Delete
                </button>

                <button
                  style={{
                    ...buttonBase,
                    background: routes.length
                      ? "linear-gradient(180deg, #b91c1c, #7f1d1d)"
                      : "rgba(127,29,29,.38)",
                    color: routes.length ? "white" : "rgba(255,255,255,.45)",
                    padding: "8px 8px",
                    fontSize: 12,
                    cursor: routes.length ? "pointer" : "not-allowed",
                  }}
                  onClick={() => {
                    if (!routes.length) return;
                    pushUndoSnapshot();
                    setRoutes([]);
                    if (selectedFieldItem?.type === "route")
                      setSelectedFieldItem(null);
                  }}
                  disabled={!routes.length}
                  title="Clear all routes"
                >
                  Clear Routes
                </button>
              </div>
            </>
          )}
        </>
      )}

      {activePanelTab === "formations" && (
        <>
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#9ca3af",
                marginBottom: 8,
              }}
            >
              OFFENSIVE FORMATIONS
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 8,
              }}
            >
              {sortedOffensePresets
                .filter((p) => p.isMain)
                .slice(0, 5)
                .map((preset, index) => {
                  const formationName = preset.name.trim();
                  const nameLength = formationName.length;
                  const formationFontSize =
                    nameLength <= 8
                      ? 17
                      : nameLength <= 13
                        ? 15
                        : nameLength <= 18
                          ? 13
                          : nameLength <= 24
                            ? 11.5
                            : 10.5;
                  const activeFormation =
                    selectedPlayFormationId === preset.id ||
                    selectedPresetDropdownId === preset.id;

                  return (
                    <button
                      key={preset.id}
                      onClick={() => loadCustomOffensePreset(preset.id)}
                      title={formationName}
                      style={{
                        ...buttonBase,
                        position: "relative",
                        width: "100%",
                        height: 82,
                        minWidth: 0,
                        padding: "12px 10px 10px",
                        display: "grid",
                        placeItems: "center",
                        overflow: "hidden",
                        borderRadius: 15,
                        background: activeFormation
                          ? "linear-gradient(180deg, #ef4444 0%, #991b1b 100%)"
                          : "linear-gradient(180deg, rgba(31,41,55,.96) 0%, rgba(9,11,16,.98) 100%)",
                        color: "white",
                        border: activeFormation
                          ? "1px solid rgba(248,113,113,.92)"
                          : "1px solid rgba(255,255,255,.10)",
                        boxShadow: activeFormation
                          ? "0 0 0 1px rgba(255,255,255,.10) inset, 0 10px 24px rgba(220,38,38,.28)"
                          : "inset 0 1px 0 rgba(255,255,255,.05), 0 8px 18px rgba(0,0,0,.24)",
                      }}
                    >
                      <span
                        style={{
                          position: "absolute",
                          top: 7,
                          left: 9,
                          minWidth: 20,
                          height: 20,
                          padding: "0 5px",
                          borderRadius: 999,
                          display: "grid",
                          placeItems: "center",
                          background: activeFormation
                            ? "rgba(255,255,255,.16)"
                            : "rgba(255,255,255,.07)",
                          border: "1px solid rgba(255,255,255,.09)",
                          color: activeFormation ? "#ffffff" : "#cbd5e1",
                          fontSize: 9,
                          fontWeight: 950,
                          lineHeight: 1,
                        }}
                      >
                        {index + 1}
                      </span>

                      <span
                        style={{
                          maxWidth: "100%",
                          fontSize: formationFontSize,
                          fontWeight: 950,
                          lineHeight: 1.08,
                          letterSpacing:
                            nameLength <= 12 ? "-0.015em" : "-0.025em",
                          textAlign: "center",
                          whiteSpace: "normal",
                          overflowWrap: "break-word",
                          wordBreak: "normal",
                          padding: "6px 2px 0",
                        }}
                      >
                        {formationName}
                      </span>
                    </button>
                  );
                })}

              <div
                style={{
                  position: "relative",
                  width: "100%",
                  height: 82,
                  minWidth: 0,
                }}
              >
                <select
                  value={
                    sortedOffensePresets.some(
                      (preset) =>
                        !preset.isMain &&
                        preset.id === selectedPresetDropdownId,
                    )
                      ? selectedPresetDropdownId
                      : ""
                  }
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedPresetDropdownId(id);
                    if (id) loadCustomOffensePreset(id);
                  }}
                  title="More offensive formations"
                  style={{
                    ...buttonBase,
                    appearance: "none",
                    WebkitAppearance: "none",
                    width: "100%",
                    height: "100%",
                    minWidth: 0,
                    padding: "14px 28px 12px 12px",
                    borderRadius: 15,
                    background:
                      "linear-gradient(180deg, rgba(31,41,55,.96) 0%, rgba(9,11,16,.98) 100%)",
                    color: "white",
                    border: "1px solid rgba(255,255,255,.10)",
                    boxShadow:
                      "inset 0 1px 0 rgba(255,255,255,.05), 0 8px 18px rgba(0,0,0,.24)",
                    fontSize: 14,
                    fontWeight: 950,
                    textAlign: "center",
                    textAlignLast: "center",
                    cursor: "pointer",
                  }}
                >
                  <option
                    value=""
                    style={{ background: "#ffffff", color: "#111827" }}
                  >
                    More...
                  </option>
                  {sortedOffensePresets
                    .filter((p) => !p.isMain)
                    .map((preset) => (
                      <option
                        key={preset.id}
                        value={preset.id}
                        style={{ background: "#ffffff", color: "#111827" }}
                      >
                        {preset.name}
                      </option>
                    ))}
                </select>

                <span
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    right: 11,
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "#94a3b8",
                    fontSize: 10,
                    pointerEvents: "none",
                  }}
                >
                  ▼
                </span>
              </div>
            </div>
          </div>

          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#9ca3af",
                marginBottom: 8,
              }}
            >
              DEFENSIVE SETS
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
              }}
            >
              {footballTeamSize === "11man" ? (
                DEFENSIVE_FRONTS_11.map((front) => (
                  <SmallButton
                    key={front}
                    label={front}
                    active={selectedDefenseFront === front}
                    onClick={() => loadDefensePreset(front)}
                  />
                ))
              ) : (
                <div style={{ color: "#9ca3af", fontSize: 13 }}>
                  Defensive formation presets are currently built for 11-man.
                  You can still move defenders manually and save packages.
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {activePanelTab === "defense" && (
        <>
          {footballTeamSize === "11man" ? (
            <>
              <div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 800,
                    color: "#9ca3af",
                    marginBottom: 8,
                  }}
                >
                  DEFENSIVE FRONTS
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 8,
                  }}
                >
                  {DEFENSIVE_FRONTS_11.map((p) => (
                    <SmallButton
                      key={p}
                      label={p}
                      active={selectedDefenseFront === p}
                      onClick={() => loadDefensePreset(p)}
                    />
                  ))}
                </div>
              </div>
              <div
                style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}
              >
                <button
                  style={{
                    ...buttonBase,
                    background: "#090b10",
                    color: "white",
                    padding: "8px 10px",
                  }}
                  onClick={() => {
                    manAssignmentsRef.current = {};
                    setManAssignments({});
                    zoneAssignmentsRef.current = [];
                    setZoneAssignments([]);
                  }}
                >
                  Clear Coverage
                </button>
              </div>
              <div
                style={{
                  background: "rgba(220,38,38,.08)",
                  border: "1px solid rgba(248,113,113,.18)",
                  borderRadius: 14,
                  padding: 10,
                  display: "grid",
                  gap: 8,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 900,
                    color: "#f87171",
                    letterSpacing: ".08em",
                  }}
                >
                  DEFENSIVE PACKAGE
                </div>
                <div style={{ color: "#d1d5db", fontSize: 12 }}>
                  Current front:{" "}
                  <strong style={{ color: "white" }}>
                    {selectedDefenseFront}
                  </strong>{" "}
                  · Coverage/blitzes are coach-built from drawings and matchups.
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr auto",
                    gap: 8,
                  }}
                >
                  <input
                    value={defensivePackageName}
                    onChange={(e) => setDefensivePackageName(e.target.value)}
                    placeholder="Example: Bear Strong Roll / Friday 3rd Down"
                    style={{
                      width: "100%",
                      background: "#090b10",
                      border: "1px solid rgba(255,255,255,.12)",
                      borderRadius: 12,
                      color: "white",
                      padding: "10px 12px",
                    }}
                  />
                  <button
                    style={{
                      ...buttonBase,
                      background: "#dc2626",
                      color: "white",
                    }}
                    onClick={saveDefensivePackage}
                  >
                    Save
                  </button>
                </div>
                {savedDefensivePackages.length > 0 && (
                  <div style={{ display: "grid", gap: 6 }}>
                    {savedDefensivePackages.map((pkg) => (
                      <div
                        key={pkg.id}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr auto auto",
                          gap: 6,
                          alignItems: "center",
                        }}
                      >
                        <button
                          style={{
                            ...buttonBase,
                            background: "#090b10",
                            color: "white",
                            textAlign: "left",
                            padding: "8px 10px",
                          }}
                          onClick={() => loadDefensivePackage(pkg.id)}
                        >
                          {pkg.name}
                        </button>
                        <button
                          style={{
                            ...buttonBase,
                            background: "#374151",
                            color: "white",
                            padding: "8px",
                          }}
                          onClick={() => overwriteDefensivePackage(pkg.id)}
                        >
                          Update
                        </button>
                        <button
                          style={{
                            ...buttonBase,
                            background: "#7f1111",
                            color: "white",
                            padding: "8px",
                          }}
                          onClick={() => deleteDefensivePackage(pkg.id)}
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div
              style={{
                color: "#d1d5db",
                background: "#090b10",
                borderRadius: 14,
                padding: 12,
                border: "1px solid rgba(255,255,255,.08)",
              }}
            >
              System defensive fronts and packages are hidden for{" "}
              {FOOTBALL_TEAM_SIZE_OPTIONS[footballTeamSize].label}. Build and
              save your own defensive looks for this team size.
            </div>
          )}
          {selectedSide === "defense" ? (
            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: "#9ca3af",
                  marginBottom: 8,
                }}
              >
                DEFENDER TECHNIQUE
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4,1fr)",
                  gap: 8,
                }}
              >
                {(
                  [
                    "0",
                    "1",
                    "2i",
                    "2",
                    "3",
                    "4i",
                    "4",
                    "5",
                    "6i",
                    "6",
                    "7",
                    "9",
                  ] as Technique[]
                ).map((tech) => (
                  <SmallButton
                    key={tech}
                    label={tech}
                    onClick={() => applyTechnique(tech)}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div
              style={{
                color: "#d1d5db",
                background: "#090b10",
                borderRadius: 14,
                padding: 12,
              }}
            >
              Select a defender to apply technique alignment.
            </div>
          )}
        </>
      )}

      {activePanelTab === "plays" && (
        <>
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: "#9ca3af",
                marginBottom: 8,
              }}
            >
              PLAYS
            </div>
            <select
              value={selectedPlayId}
              onChange={(e) => loadPlay(e.target.value)}
              style={{
                width: "100%",
                background: "#090b10",
                color: "white",
                border: "none",
                borderRadius: 14,
                padding: "10px 8px",
                fontWeight: 700,
              }}
            >
              <option value="">No saved play / formations only</option>
              {visibleSavedPlays.map((play) => (
                <option key={play.id} value={play.id}>
                  {play.preloadOnOpen ? "★ " : ""}
                  {play.name}
                </option>
              ))}
            </select>
          </div>
          <div style={{ color: "#9ca3af", fontSize: 13 }}>
            Create or manage saved plays from the Tools section.
          </div>
        </>
      )}
    </>
  );

  const fullscreenPanelTabs = (
    <div
      style={{
        display: "flex",
        gap: 5,
        alignItems: "center",
        flexWrap: "nowrap",
      }}
    >
      {(
        [
          ["player", "Player"],
          ["routes", "Routes"],
          ["formations", "Forms"],
          ["defense", "Def"],
          ["plays", "Plays"],
        ] as [PanelTab, string][]
      ).map(([tab, label]) => (
        <button
          key={tab}
          style={{
            ...buttonBase,
            background:
              activePanelTab === tab ? "rgba(220,38,38,.88)" : "rgba(2,6,23,.62)",
            color: "white",
            padding: "7px 9px",
            fontSize: 10,
            minWidth: 58,
            whiteSpace: "nowrap",
          }}
          onClick={() => {
            setShowFullscreenPlayerDetails(false);
            setActivePanelTab(tab);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );

  const fullscreenPlayerPanelContent = (
    <div
      style={{
        display: "grid",
        gridTemplateRows: "auto auto",
        gap: 6,
        width: "100%",
        minWidth: 0,
      }}
    >
      {fullscreenPanelTabs}

      {activePanelTab === "player" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "auto minmax(120px,.55fr) minmax(250px,1.15fr) auto auto",
            alignItems: "center",
            gap: 8,
            minWidth: 0,
          }}
        >
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              display: "grid",
              placeItems: "center",
              background: "rgba(220,38,38,.82)",
              border: "1px solid rgba(255,255,255,.15)",
              color: "white",
              fontWeight: 950,
              fontSize: 16,
            }}
          >
            {selectedPlayer.position}
          </div>

          <input
            value={selectedPlayer.position}
            onChange={(e) => updateSelectedPlayerLabel(e.target.value)}
            title="Player label"
            style={{
              width: "100%",
              height: 32,
              background: "rgba(2,6,23,.46)",
              border: "1px solid rgba(255,255,255,.10)",
              borderRadius: 9,
              color: "white",
              padding: "0 9px",
              fontWeight: 850,
              outline: "none",
            }}
          />

          <div
            style={{
              transform: "scale(.62)",
              transformOrigin: "left center",
              width: "160%",
              height: 32,
              display: "flex",
              alignItems: "center",
            }}
          >
            <ColorSwatches
              selectedColor={
                selectedPlayer.color ??
                (selectedSide === "defense" ? "#dc2626" : "#f3f4f6")
              }
              onSelect={updateSelectedPlayerColor}
            />
          </div>

          {selectedSide === "offense" ? (
            <button
              style={{
                ...buttonBase,
                background: "rgba(220,38,38,.78)",
                color: "white",
                padding: "8px 9px",
                fontSize: 10,
                whiteSpace: "nowrap",
              }}
              onClick={() =>
                setOffensePlayers((players) => autoSpaceOffensiveLine(players))
              }
            >
              Auto Space
            </button>
          ) : (
            <button
              style={{
                ...buttonBase,
                background: defensiveReadPlayerIds.includes(selectedPlayer.id)
                  ? "linear-gradient(180deg, #a855f7 0%, #6d28d9 100%)"
                  : "rgba(2,6,23,.58)",
                color: "white",
                padding: "8px 9px",
                fontSize: 10,
                whiteSpace: "nowrap",
              }}
              onClick={() => {
                const nextReadPlayerIds = defensiveReadPlayerIds.includes(
                  selectedPlayer.id,
                )
                  ? defensiveReadPlayerIds.filter(
                      (id) => id !== selectedPlayer.id,
                    )
                  : [...defensiveReadPlayerIds, selectedPlayer.id];

                setDefensiveReadPlayerIds(nextReadPlayerIds);

                realtimeChannelRef.current?.send({
                  type: "broadcast",
                  event: "board-event",
                  payload: {
                    type: "SET_READ_KEY",
                    defensiveReadPlayerIds: nextReadPlayerIds,
                  },
                });
              }}
            >
              {defensiveReadPlayerIds.includes(selectedPlayer.id)
                ? "Read Key"
                : "Mark Read"}
            </button>
          )}

          <button
            style={{
              ...buttonBase,
              background: "rgba(127,29,29,.72)",
              color: "white",
              padding: "8px 9px",
              fontSize: 10,
              whiteSpace: "nowrap",
            }}
            onClick={() =>
              clearAllBoardMarkup({ broadcast: true, pushUndo: true })
            }
            title="Clear drawings, routes, zones, and man assignments"
          >
            Clear All
          </button>
        </div>
      )}

      {activePanelTab === "routes" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "140px minmax(150px,1fr) minmax(150px,1fr) auto auto auto auto",
            gap: 7,
            alignItems: "center",
            minWidth: 0,
          }}
        >
          <select
            value={routeType}
            onChange={(e) => setRouteType(e.target.value as RouteType)}
            style={{
              height: 32,
              background: "rgba(2,6,23,.56)",
              color: "white",
              border: "1px solid rgba(255,255,255,.10)",
              borderRadius: 9,
              padding: "0 8px",
              fontWeight: 800,
            }}
            disabled={selectedSide !== "offense"}
            title="Route type"
          >
            {(
              [
                "Go",
                "Slant",
                "Out",
                "In",
                "Post",
                "Corner",
                "Curl",
                "Comeback",
              ] as RouteType[]
            ).map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          <label style={{ display: "grid", gap: 2, minWidth: 0, fontSize: 9 }}>
            <span>Break {breakDepth} yd</span>
            <input
              type="range"
              min={1}
              max={25}
              value={breakDepth}
              onChange={(e) => setBreakDepth(Number(e.target.value))}
              disabled={selectedSide !== "offense"}
              style={{ width: "100%" }}
            />
          </label>

          <label style={{ display: "grid", gap: 2, minWidth: 0, fontSize: 9 }}>
            <span>Finish {finishDepth} yd</span>
            <input
              type="range"
              min={1}
              max={25}
              value={finishDepth}
              onChange={(e) => setFinishDepth(Number(e.target.value))}
              disabled={selectedSide !== "offense"}
              style={{ width: "100%" }}
            />
          </label>

          <button
            style={{
              ...buttonBase,
              background: "#dc2626",
              color: "white",
              padding: "8px 9px",
              fontSize: 10,
            }}
            onClick={applyRoute}
            disabled={selectedSide !== "offense"}
          >
            Apply
          </button>

          <button
            style={{
              ...buttonBase,
              background: undoStack.length ? "#111827" : "rgba(15,23,42,.40)",
              color: undoStack.length ? "white" : "rgba(255,255,255,.40)",
              padding: "8px 9px",
              fontSize: 10,
            }}
            onClick={undoLastAction}
            disabled={!undoStack.length}
          >
            Undo
          </button>

          <button
            style={{
              ...buttonBase,
              background:
                selectedFieldItem?.type === "route"
                  ? "#7f1d1d"
                  : "rgba(127,29,29,.35)",
              color:
                selectedFieldItem?.type === "route"
                  ? "white"
                  : "rgba(255,255,255,.40)",
              padding: "8px 9px",
              fontSize: 10,
            }}
            onClick={deleteSelectedFieldItem}
            disabled={selectedFieldItem?.type !== "route"}
          >
            Delete
          </button>

          <button
            style={{
              ...buttonBase,
              background: routes.length ? "#7f1111" : "rgba(127,29,29,.35)",
              color: routes.length ? "white" : "rgba(255,255,255,.40)",
              padding: "8px 9px",
              fontSize: 10,
            }}
            onClick={() => {
              if (!routes.length) return;
              pushUndoSnapshot();
              setRoutes([]);
              if (selectedFieldItem?.type === "route") setSelectedFieldItem(null);
            }}
            disabled={!routes.length}
          >
            Clear
          </button>
        </div>
      )}

      {activePanelTab === "formations" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr auto",
            gap: 8,
            alignItems: "center",
            minWidth: 0,
          }}
        >
          <select
            value={selectedPresetDropdownId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedPresetDropdownId(id);
              if (id) loadCustomOffensePreset(id);
            }}
            style={{
              height: 32,
              minWidth: 0,
              background: "rgba(2,6,23,.56)",
              color: "white",
              border: "1px solid rgba(255,255,255,.10)",
              borderRadius: 9,
              padding: "0 8px",
              fontWeight: 800,
            }}
          >
            <option value="">Offensive Formation...</option>
            {sortedOffensePresets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>

          <select
            value={selectedDefenseFront}
            onChange={(e) => loadDefensePreset(e.target.value as DefensePreset)}
            
            style={{
              height: 32,
              minWidth: 0,
              background: "rgba(2,6,23,.56)",
              color: "white",
              border: "1px solid rgba(255,255,255,.10)",
              borderRadius: 9,
              padding: "0 8px",
              fontWeight: 800,
            }}
          >
            {footballTeamSize === "11man" ? (
              DEFENSIVE_FRONTS_11.map((front) => (
                <option key={front} value={front}>
                  {front}
                </option>
              ))
            ) : (
              <option>Custom defense only</option>
            )}
          </select>

          <button
            style={{
              ...buttonBase,
              background: "rgba(2,6,23,.60)",
              color: "white",
              padding: "8px 10px",
              fontSize: 10,
            }}
            onClick={() => setActivePanelTab("player")}
          >
            Done
          </button>
        </div>
      )}

      {activePanelTab === "defense" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "135px 95px 130px minmax(160px,1fr) 140px auto auto auto",
            gap: 6,
            alignItems: "center",
            minWidth: 0,
          }}
        >
          <select
            value={selectedDefenseFront}
            onChange={(e) => loadDefensePreset(e.target.value as DefensePreset)}
            
            style={{
              height: 32,
              minWidth: 0,
              background: "rgba(2,6,23,.56)",
              color: "white",
              border: "1px solid rgba(255,255,255,.10)",
              borderRadius: 9,
              padding: "0 7px",
              fontWeight: 800,
            }}
          >
            {footballTeamSize === "11man" ? (
              DEFENSIVE_FRONTS_11.map((front) => (
                <option key={front} value={front}>
                  {front}
                </option>
              ))
            ) : (
              <option>Custom</option>
            )}
          </select>

          <select
            defaultValue=""
            onChange={(e) => {
              const value = e.target.value as Technique;
              if (value) applyTechnique(value);
              e.currentTarget.value = "";
            }}
            disabled={selectedSide !== "defense"}
            style={{
              height: 32,
              background: "rgba(2,6,23,.56)",
              color: "white",
              border: "1px solid rgba(255,255,255,.10)",
              borderRadius: 9,
              padding: "0 7px",
              fontWeight: 800,
            }}
          >
            <option value="">Technique</option>
            {(
              ["0", "1", "2i", "2", "3", "4i", "4", "5", "6i", "6", "7", "9"] as Technique[]
            ).map((tech) => (
              <option key={tech} value={tech}>
                {tech}
              </option>
            ))}
          </select>

          <button
            style={{
              ...buttonBase,
              background: "rgba(2,6,23,.60)",
              color: "white",
              padding: "8px 8px",
              fontSize: 10,
              whiteSpace: "nowrap",
            }}
            onClick={() => {
              manAssignmentsRef.current = {};
              setManAssignments({});
              zoneAssignmentsRef.current = [];
              setZoneAssignments([]);
            }}
          >
            Clear Coverage
          </button>

          <input
            value={defensivePackageName}
            onChange={(e) => setDefensivePackageName(e.target.value)}
            placeholder="Package name"
            style={{
              width: "100%",
              height: 32,
              minWidth: 0,
              background: "rgba(2,6,23,.46)",
              border: "1px solid rgba(255,255,255,.10)",
              borderRadius: 9,
              color: "white",
              padding: "0 8px",
            }}
          />

          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) loadDefensivePackage(e.target.value);
            }}
            style={{
              height: 32,
              minWidth: 0,
              background: "rgba(2,6,23,.56)",
              color: "white",
              border: "1px solid rgba(255,255,255,.10)",
              borderRadius: 9,
              padding: "0 7px",
              fontWeight: 800,
            }}
          >
            <option value="">Saved Package...</option>
            {savedDefensivePackages.map((pkg) => (
              <option key={pkg.id} value={pkg.id}>
                {pkg.name}
              </option>
            ))}
          </select>

          <button
            style={{
              ...buttonBase,
              background: "#dc2626",
              color: "white",
              padding: "8px 8px",
              fontSize: 10,
            }}
            onClick={saveDefensivePackage}
          >
            Save
          </button>

          <button
            style={{
              ...buttonBase,
              background: "#374151",
              color: "white",
              padding: "8px 8px",
              fontSize: 10,
            }}
            onClick={() => {
              const selected = savedDefensivePackages.find(
                (pkg) => pkg.name === defensivePackageName,
              );
              if (selected) overwriteDefensivePackage(selected.id);
            }}
            disabled={
              !savedDefensivePackages.some(
                (pkg) => pkg.name === defensivePackageName,
              )
            }
          >
            Update
          </button>

          <button
            style={{
              ...buttonBase,
              background: "#7f1111",
              color: "white",
              padding: "8px 8px",
              fontSize: 10,
            }}
            onClick={() => {
              const selected = savedDefensivePackages.find(
                (pkg) => pkg.name === defensivePackageName,
              );
              if (selected) deleteDefensivePackage(selected.id);
            }}
            disabled={
              !savedDefensivePackages.some(
                (pkg) => pkg.name === defensivePackageName,
              )
            }
          >
            Delete
          </button>
        </div>
      )}

      {activePanelTab === "plays" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(260px,1fr) auto",
            gap: 8,
            alignItems: "center",
            minWidth: 0,
          }}
        >
          <select
            value={selectedPlayId}
            onChange={(e) => loadPlay(e.target.value)}
            style={{
              height: 32,
              minWidth: 0,
              background: "rgba(2,6,23,.56)",
              color: "white",
              border: "1px solid rgba(255,255,255,.10)",
              borderRadius: 9,
              padding: "0 8px",
              fontWeight: 800,
            }}
          >
            <option value="">Saved Play...</option>
            {visibleSavedPlays.map((play) => (
              <option key={play.id} value={play.id}>
                {play.preloadOnOpen ? "★ " : ""}
                {play.name}
              </option>
            ))}
          </select>

          <button
            style={{
              ...buttonBase,
              background: "rgba(2,6,23,.60)",
              color: "white",
              padding: "8px 10px",
              fontSize: 10,
            }}
            onClick={() => setActivePanelTab("player")}
          >
            Done
          </button>
        </div>
      )}
    </div>
  );

  useEffect(() => {
    function updateFieldSize() {
      if (fieldRef.current) {
        setFieldPixelHeight(fieldRef.current.offsetHeight);
        setFieldPixelWidth(fieldRef.current.offsetWidth);
      }
    }

    updateFieldSize();
    window.addEventListener("resize", updateFieldSize);
    return () => window.removeEventListener("resize", updateFieldSize);
  }, [fieldFullscreen]);

  useEffect(() => {
    if (!footballTeamSizeHydrated) return;

    setFormationsHydrated(false);
    setStartupRankOneFormationId("");
    didOpenRankOneFormationRef.current = false;

    const savedPresets = window.localStorage.getItem(
      "coachboard_custom_offense_presets",
    );
    const savedRankOrder = window.localStorage.getItem(
      "coachboard_top_formation_order",
    );
    const savedRankOneFormationId = window.localStorage.getItem(
      "coachboard_rank1_formation_id",
    );
    const savedDeletedSystemFormationIds = window.localStorage.getItem(
      "coachboard_deleted_system_formation_ids",
    );

    try {
      formationStorageInvalidRef.current = false;
      let deletedSystemFormationIds: string[] = [];
      if (savedDeletedSystemFormationIds) {
        const parsedDeleted = JSON.parse(savedDeletedSystemFormationIds);
        if (Array.isArray(parsedDeleted)) {
          deletedSystemFormationIds = parsedDeleted.filter(
            (id): id is string => typeof id === "string",
          );
        }
      }

      const deletedSystemFormationIdSet = new Set(
        deletedSystemFormationIds,
      );

      const systemPresets = makeDefaultOffensePresets(
        footballTeamSize,
      ).filter(
        (preset) => !deletedSystemFormationIdSet.has(preset.id),
      );

      const parsedPresets = savedPresets
        ? (JSON.parse(savedPresets) as CustomOffensePreset[])
        : [];
      if (!Array.isArray(parsedPresets)) {
        throw new Error("Invalid saved formation data — preserved for recovery");
      }

      const userPresets = Array.isArray(parsedPresets)
        ? parsedPresets
            .filter((preset) => !preset.id.startsWith("default-"))
            .map((preset) => ({
              ...preset,
              isSystem: false,
              players: normalizeOffenseOnLOS(preset.players),
              middlePlayers: preset.middlePlayers
                ? normalizeOffenseOnLOS(preset.middlePlayers)
                : undefined,
            }))
        : [];

      const merged = [...systemPresets, ...userPresets];

      let rankedIds: string[] = [];
      if (savedRankOrder) {
        const parsedRankOrder = JSON.parse(savedRankOrder);
        if (Array.isArray(parsedRankOrder)) {
          rankedIds = parsedRankOrder
            .filter((id): id is string => typeof id === "string")
            .slice(0, 5)
            .filter((id) => merged.some((preset) => preset.id === id));
        }
      }

      // A coach's explicitly saved #1 formation wins over the system defaults.
      if (
        savedRankOneFormationId &&
        merged.some((preset) => preset.id === savedRankOneFormationId)
      ) {
        rankedIds = [
          savedRankOneFormationId,
          ...rankedIds.filter((id) => id !== savedRankOneFormationId),
        ].slice(0, 5);
      }

      let hydratedPresets: CustomOffensePreset[];

      if (rankedIds.length > 0) {
        const rankSet = new Set(rankedIds);

        const rankedPresets = rankedIds
          .map((id) => merged.find((preset) => preset.id === id))
          .filter(Boolean)
          .map((preset) => ({ ...preset!, isMain: true }));

        const remainingPresets = merged
          .filter((preset) => !rankSet.has(preset.id))
          .map((preset) => ({ ...preset, isMain: false }));

        hydratedPresets = [...rankedPresets, ...remainingPresets];
      } else {
        hydratedPresets = merged;
      }

      const rankOne =
        hydratedPresets.find((preset) => preset.isMain) ??
        hydratedPresets[0];

      setCustomOffensePresets(hydratedPresets);
      setStartupRankOneFormationId(rankOne?.id ?? "");
      setFormationsHydrated(true);
    } catch (error) {
      // Preserve the original localStorage value for recovery instead of
      // overwriting malformed saved data with an empty/default list.
      console.warn("CoachBoard formation data could not be read safely:", error);
      formationStorageInvalidRef.current = true;
      const fallbackPresets = makeDefaultOffensePresets(footballTeamSize);
      const rankOne =
        fallbackPresets.find((preset) => preset.isMain) ??
        fallbackPresets[0];

      setCustomOffensePresets(fallbackPresets);
      setStartupRankOneFormationId(rankOne?.id ?? "");
      setFormationsHydrated(true);
    }
  }, [footballTeamSize, footballTeamSizeHydrated]);

  useEffect(() => {
    if (!formationsHydrated) return;
    if (formationStorageInvalidRef.current) return;
    if (!didOpenRankOneFormationRef.current) return;

    const userOnly = customOffensePresets.filter((preset) => !preset.isSystem);
    window.localStorage.setItem(
      "coachboard_custom_offense_presets",
      JSON.stringify(userOnly),
    );

    const rankedIds = customOffensePresets
      .filter((preset) => preset.isMain)
      .slice(0, 5)
      .map((preset) => preset.id);

    window.localStorage.setItem(
      "coachboard_top_formation_order",
      JSON.stringify(rankedIds),
    );

    if (rankedIds[0]) {
      window.localStorage.setItem(
        "coachboard_rank1_formation_id",
        rankedIds[0],
      );
    } else {
      window.localStorage.removeItem("coachboard_rank1_formation_id");
    }
  }, [customOffensePresets, formationsHydrated]);

  useEffect(() => {
    if (!footballTeamSizeHydrated) return;
    if (!formationsHydrated) return;
    // Wait for the saved board to restore before deciding whether a ranked
    // formation should replace it. This prevents a late board-load race.
    if (!boardPersistenceReady) return;
    if (didOpenRankOneFormationRef.current) return;
    if (!startupRankOneFormationId) return;

    // If this browser/account already restored a persisted board for the
    // current room, that board wins over the normal #1-formation startup.
    // Otherwise the automatic formation loader would clear routes/lines
    // immediately after persistence restored them.
    if (
      activeBoardHadSavedSnapshotRef.current &&
      !restoredBoardWasSpecialTeamsRef.current
    ) {
      didOpenRankOneFormationRef.current = true;
      return;
    }

    const rankedFormation = customOffensePresets.find(
      (preset) => preset.id === startupRankOneFormationId,
    );

    if (!rankedFormation) return;

    didOpenRankOneFormationRef.current = true;
    loadCustomOffensePreset(rankedFormation.id);
  }, [
    customOffensePresets,
    footballTeamSizeHydrated,
    formationsHydrated,
    startupRankOneFormationId,
    boardPersistenceReady,
  ]);

  useEffect(() => {
    const saved = window.localStorage.getItem("coachboard_saved_plays");
    if (!saved) return;

    try {
      const parsed = JSON.parse(saved) as SavedPlay[];
      if (!Array.isArray(parsed)) {
        libraryStorageInvalidKeysRef.current.add("coachboard_saved_plays");
        return;
      }
      setSavedPlays(parsed);

      // CoachBoard now opens to the #1 ranked formation instead of
      // automatically opening a previously marked preload play.
    } catch {
      libraryStorageInvalidKeysRef.current.add("coachboard_saved_plays");
      setSavedPlays([]);
    }
  }, []);

  useEffect(() => {
    if (!savedLibraryHydrated) return;
    if (libraryStorageInvalidKeysRef.current.has("coachboard_saved_plays")) return;
    window.localStorage.setItem(
      "coachboard_saved_plays",
      JSON.stringify(savedPlays),
    );
  }, [savedPlays, savedLibraryHydrated]);

  useEffect(() => {
    const saved = window.localStorage.getItem("coachboard_play_folders");
    if (!saved) return;

    try {
      const parsed = JSON.parse(saved) as PlayFolder[];
      if (Array.isArray(parsed)) setPlayFolders(parsed);
      else libraryStorageInvalidKeysRef.current.add("coachboard_play_folders");
    } catch {
      libraryStorageInvalidKeysRef.current.add("coachboard_play_folders");
      setPlayFolders([]);
    }
  }, []);

  useEffect(() => {
    if (!savedLibraryHydrated) return;
    if (libraryStorageInvalidKeysRef.current.has("coachboard_play_folders")) return;
    window.localStorage.setItem(
      "coachboard_play_folders",
      JSON.stringify(playFolders),
    );
  }, [playFolders, savedLibraryHydrated]);

  useEffect(() => {
    const saved = window.localStorage.getItem("coachboard_playbooks");
    if (!saved) return;

    try {
      const parsed = JSON.parse(saved) as Playbook[];
      if (Array.isArray(parsed)) setPlaybooks(parsed);
      else libraryStorageInvalidKeysRef.current.add("coachboard_playbooks");
    } catch {
      libraryStorageInvalidKeysRef.current.add("coachboard_playbooks");
      setPlaybooks([]);
    }
  }, []);

  useEffect(() => {
    if (!savedLibraryHydrated) return;
    if (libraryStorageInvalidKeysRef.current.has("coachboard_playbooks")) return;
    window.localStorage.setItem(
      "coachboard_playbooks",
      JSON.stringify(playbooks),
    );
  }, [playbooks, savedLibraryHydrated]);

  useEffect(() => {
    const saved = window.localStorage.getItem("coachboard_play_concepts");
    if (!saved) return;

    try {
      const parsed = JSON.parse(saved) as PlayConcept[];
      if (Array.isArray(parsed)) setPlayConcepts(parsed);
      else libraryStorageInvalidKeysRef.current.add("coachboard_play_concepts");
    } catch {
      libraryStorageInvalidKeysRef.current.add("coachboard_play_concepts");
      setPlayConcepts([]);
    }
  }, []);

  useEffect(() => {
    if (!savedLibraryHydrated) return;
    if (libraryStorageInvalidKeysRef.current.has("coachboard_play_concepts")) return;
    window.localStorage.setItem(
      "coachboard_play_concepts",
      JSON.stringify(playConcepts),
    );
  }, [playConcepts, savedLibraryHydrated]);

  useEffect(() => {
    const saved = window.localStorage.getItem("coachboard_game_plans");
    if (!saved) return;

    try {
      const parsed = JSON.parse(saved) as GamePlan[];
      if (Array.isArray(parsed)) setGamePlans(parsed);
      else libraryStorageInvalidKeysRef.current.add("coachboard_game_plans");
    } catch {
      libraryStorageInvalidKeysRef.current.add("coachboard_game_plans");
      setGamePlans([]);
    }
  }, []);

  useEffect(() => {
    if (!savedLibraryHydrated) return;
    if (libraryStorageInvalidKeysRef.current.has("coachboard_game_plans")) return;
    window.localStorage.setItem(
      "coachboard_game_plans",
      JSON.stringify(gamePlans),
    );
  }, [gamePlans, savedLibraryHydrated]);

  useEffect(() => {
    const saved = window.localStorage.getItem("coachboard_defensive_packages");
    if (!saved) return;
    try {
      const parsed = JSON.parse(saved) as DefensivePackage[];
      if (Array.isArray(parsed)) setSavedDefensivePackages(parsed);
      else libraryStorageInvalidKeysRef.current.add("coachboard_defensive_packages");
    } catch {
      libraryStorageInvalidKeysRef.current.add("coachboard_defensive_packages");
      setSavedDefensivePackages([]);
    }
  }, []);

  // All play/formation library reads have now run. Never persist the empty
  // React startup arrays over existing browser data before hydration.
  useEffect(() => {
    setSavedLibraryHydrated(true);
  }, []);

  useEffect(() => {
    if (!savedLibraryHydrated) return;
    if (libraryStorageInvalidKeysRef.current.has("coachboard_defensive_packages")) return;
    window.localStorage.setItem(
      "coachboard_defensive_packages",
      JSON.stringify(savedDefensivePackages),
    );
  }, [savedDefensivePackages, savedLibraryHydrated]);

  useEffect(() => {
    const saved = window.localStorage.getItem("coachboard_team_branding");
    if (!saved) return;

    try {
      const parsed = JSON.parse(saved) as TeamBranding;
      const savedSchool = (parsed.schoolName ?? "").toUpperCase();
      const savedMascot = (parsed.mascot ?? "").toUpperCase();

      // This clears the old built-in Hershey/Panthers default from earlier test versions.
      // Coaches can still customize their own team later in Team Setup.
      if (savedSchool === "HERSHEY" || savedMascot === "PANTHERS") {
        window.localStorage.removeItem("coachboard_team_branding");
        setTeamBranding(DEFAULT_TEAM_BRANDING);
        return;
      }

      setTeamBranding({
        ...DEFAULT_TEAM_BRANDING,
        ...parsed,
      });
    } catch {
      setTeamBranding(DEFAULT_TEAM_BRANDING);
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem(
      "coachboard_team_branding",
      JSON.stringify(teamBranding),
    );
  }, [teamBranding]);

  useEffect(() => {
    const saved = window.localStorage.getItem(
      "coachboard_field_template",
    ) as FieldTemplate | null;

    if (saved && FIELD_HASH_PRESETS[saved]) {
      setFieldTemplate(saved);
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem("coachboard_field_template", fieldTemplate);
  }, [fieldTemplate]);

  useEffect(() => {
    // One-time default update: old versions automatically saved OFF even if
    // the coach never picked a field color. Start everyone in B&W once, then
    // keep the coach's explicit ON/OFF preference on future visits.
    const initializedKey = "coachboard_bw_default_on_initialized_v1";
    if (window.localStorage.getItem(initializedKey) !== "true") {
      window.localStorage.setItem(initializedKey, "true");
      setFieldBlackWhiteMode(true);
      return;
    }
    const saved = window.localStorage.getItem("coachboard_black_white_mode");
    if (saved !== null) {
      setFieldBlackWhiteMode(saved === "true");
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem(
      "coachboard_black_white_mode",
      String(fieldBlackWhiteMode),
    );
  }, [fieldBlackWhiteMode]);

  useEffect(() => {
    const saved = window.localStorage.getItem(
      "coachboard_coach_focus",
    ) as CoachFocus | null;

    // Always start in an ordinary view so saved formations and plays are
    // accessible, even if the coach last closed the app on Special Teams.
    // Loading a ST preset during hydration used to overwrite the normal lineup.
    setCoachFocus(saved === "defense" ? "defense" : "offense");
    setCoachFocusHydrated(true);
  }, []);

  useEffect(() => {
    if (!coachFocusHydrated) return;
    window.localStorage.setItem("coachboard_coach_focus", coachFocus);
  }, [coachFocus, coachFocusHydrated]);

  useEffect(() => {
    const saved = window.localStorage.getItem(
      "coachboard_special_teams_preset",
    ) as SpecialTeamsPreset | null;

    if (saved && SPECIAL_TEAMS_PRESETS.includes(saved)) {
      setSpecialTeamsPreset(saved);
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem(
      "coachboard_special_teams_preset",
      specialTeamsPreset,
    );
  }, [specialTeamsPreset]);

  useEffect(() => {
    const saved = window.localStorage.getItem(
      "coachboard_9man_field_length",
    ) as NineManFieldLength | null;

    if (saved === "80" || saved === "100") {
      setNineManFieldLength(saved);
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem(
      "coachboard_9man_field_length",
      nineManFieldLength,
    );
  }, [nineManFieldLength]);

  useEffect(() => {
    if (
      coachFocus === "specialTeams" &&
      footballTeamSize === "9man" &&
      (specialTeamsPreset === "Kickoff" ||
        specialTeamsPreset === "Kickoff Return")
    ) {
      loadSpecialTeamsPreset(specialTeamsPreset);
    }
    // Only the 9-man field-length switch should trigger this regeneration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nineManFieldLength]);

  useEffect(() => {
    const saved = window.localStorage.getItem(
      "coachboard_football_team_size",
    ) as FootballTeamSize | null;

    const startupTeamSize =
      saved && FOOTBALL_TEAM_SIZE_OPTIONS[saved]
        ? saved
        : DEFAULT_FOOTBALL_TEAM_SIZE;

    const nextOffensePlayers = getDefaultOffensePlayers(startupTeamSize);
    const nextDefensePlayers = getDefaultDefensePlayers(startupTeamSize);

    setFootballTeamSize(startupTeamSize);
    middleOffensePlayersRef.current = nextOffensePlayers.map((player) => ({
      ...player,
    }));
    middleDefensePlayersRef.current = nextDefensePlayers.map((player) => ({
      ...player,
    }));
    setOffensePlayers(nextOffensePlayers);
    applyDefensePlayers(nextDefensePlayers);
    setSelectedPlayerId(nextOffensePlayers[0]?.id ?? "x");
    setSelectedSide("offense");
    setSelectedPlayId("");
    setSelectedPlayFormationId("");

    // Only after the saved football type is established do we allow
    // formation hydration to load the coach's true #1 ranked formation.
    setFootballTeamSizeHydrated(true);
  }, []);

  useEffect(() => {
    if (!footballTeamSizeHydrated) return;

    window.localStorage.setItem(
      "coachboard_football_team_size",
      footballTeamSize,
    );
  }, [footballTeamSize, footballTeamSizeHydrated]);

  function isSpecialTeamsLineup(players: Player[] | undefined): boolean {
    return Boolean(
      players?.length &&
        players.some((player) =>
          /^(?:st-|std-|ko-|kr-)/.test(player.id),
        ),
    );
  }

  function getStandardViewBackupKey() {
    return `${getBoardPersistenceKey()}:standard-view-players`;
  }

  function readStandardViewBackup() {
    if (typeof window === "undefined") return null;
    try {
      const stored = window.localStorage.getItem(getStandardViewBackupKey());
      if (!stored) return null;
      const parsed = JSON.parse(stored) as typeof standardViewSnapshotRef.current;
      return parsed &&
        Array.isArray(parsed.offense) &&
        parsed.offense.length > 0 &&
        Array.isArray(parsed.defense) &&
        !isSpecialTeamsLineup(parsed.offense)
        ? parsed
        : null;
    } catch {
      return null;
    }
  }

  function getBoardPersistenceKey() {
    const accountId = user?.id ?? "anonymous";
    const boardId = ROOM_ID || "local-board";
    return `coachboard_live_board_state:${accountId}:${boardId}`;
  }

  function getBoardBackupKey() {
    return `${getBoardPersistenceKey()}:last-working-copy`;
  }

  function boardSnapshotHasMarkup(
    snapshot: Partial<PersistedBoardState> | null | undefined,
  ) {
    if (!snapshot) return false;

    return (
      (Array.isArray(snapshot.drawnLines) && snapshot.drawnLines.length > 0) ||
      (Array.isArray(snapshot.routes) && snapshot.routes.length > 0) ||
      (Array.isArray(snapshot.zoneAssignments) &&
        snapshot.zoneAssignments.length > 0) ||
      Boolean(
        snapshot.manAssignments &&
          Object.keys(snapshot.manAssignments).length > 0,
      )
    );
  }

  useEffect(() => {
    if (typeof window === "undefined" || !user) return;

    const storageKey = getBoardPersistenceKey();

    // Prevent the outgoing board from being written into a newly selected
    // room while React is switching room state.
    activeBoardStorageKeyRef.current = null;
    setBoardPersistenceReady(false);

    const saved = window.localStorage.getItem(storageKey);
    const backupSaved = window.localStorage.getItem(getBoardBackupKey());

    let savedStateText = saved;

    try {
      const primaryParsed = saved
        ? (JSON.parse(saved) as Partial<PersistedBoardState>)
        : null;
      const backupParsed = backupSaved
        ? (JSON.parse(backupSaved) as Partial<PersistedBoardState>)
        : null;

      // If a transient startup render ever wrote an empty board to the
      // primary key, keep the last real working copy instead. Clear All
      // removes both keys, so an intentional board clear still stays clear.
      if (
        !boardSnapshotHasMarkup(primaryParsed) &&
        boardSnapshotHasMarkup(backupParsed)
      ) {
        savedStateText = backupSaved;
      }
    } catch {
      // The normal parse block below will handle any malformed saved state.
    }

    activeBoardHadSavedSnapshotRef.current = Boolean(savedStateText);
    restoredBoardWasSpecialTeamsRef.current = false;
    boardStorageInvalidRef.current = false;

    if (savedStateText) {
      try {
        const parsed = JSON.parse(
          savedStateText,
        ) as Partial<PersistedBoardState>;

        const persistedOffense = Array.isArray(parsed.offensePlayers)
          ? parsed.offensePlayers
          : undefined;
        const persistedDefense = Array.isArray(parsed.defensePlayers)
          ? parsed.defensePlayers
          : undefined;
        const persistedWasSpecialTeams = isSpecialTeamsLineup(persistedOffense);
        const savedNormalView = readStandardViewBackup();
        const restoredOffense = persistedWasSpecialTeams
          ? savedNormalView?.offense
          : persistedOffense;
        const restoredDefense = persistedWasSpecialTeams
          ? savedNormalView?.defense
          : persistedDefense;

        restoredBoardWasSpecialTeamsRef.current =
          persistedWasSpecialTeams && !savedNormalView;

        if (restoredOffense?.length) {
          setOffensePlayers(restoredOffense);
          middleOffensePlayersRef.current =
            (persistedWasSpecialTeams
              ? savedNormalView?.middleOffense
              : undefined) ?? restoredOffense.map((player) => ({ ...player }));
        }
        if (restoredDefense?.length) {
          setDefensePlayers(restoredDefense);
          middleDefensePlayersRef.current =
            (persistedWasSpecialTeams
              ? savedNormalView?.middleDefense
              : undefined) ?? restoredDefense.map((player) => ({ ...player }));
        }
        if (savedNormalView && persistedWasSpecialTeams) {
          standardViewSnapshotRef.current = savedNormalView;
        }

        const nextLines = Array.isArray(parsed.drawnLines)
          ? parsed.drawnLines
          : [];
        drawnLinesRef.current = nextLines.map((line) => ({ ...line }));
        setDrawnLines(drawnLinesRef.current);

        const nextRoutes = Array.isArray(parsed.routes) ? parsed.routes : [];
        routesRef.current = nextRoutes.map((route) => ({ ...route }));
        setRoutes(routesRef.current);

        const nextZones = Array.isArray(parsed.zoneAssignments)
          ? parsed.zoneAssignments
          : [];
        zoneAssignmentsRef.current = nextZones.map((zone) => ({ ...zone }));
        setZoneAssignments(zoneAssignmentsRef.current);

        const nextManAssignments =
          parsed.manAssignments &&
          typeof parsed.manAssignments === "object"
            ? parsed.manAssignments
            : {};
        manAssignmentsRef.current = { ...nextManAssignments };
        setManAssignments(manAssignmentsRef.current);

        if (
          parsed.ballSpot === "leftHash" ||
          parsed.ballSpot === "middle" ||
          parsed.ballSpot === "rightHash"
        ) {
          setBallSpot(parsed.ballSpot);
        }

        if (
          parsed.selectedSide === "offense" ||
          parsed.selectedSide === "defense"
        ) {
          setSelectedSide(parsed.selectedSide);
        }
      } catch (error) {
        console.warn("Unable to restore saved CoachBoard whiteboard:", error);
        boardStorageInvalidRef.current = true;
        // Do not autosave a blank board over the unreadable original.
        activeBoardHadSavedSnapshotRef.current = false;
      }
    } else {
      drawnLinesRef.current = [];
      setDrawnLines([]);

      routesRef.current = [];
      setRoutes([]);

      zoneAssignmentsRef.current = [];
      setZoneAssignments([]);

      manAssignmentsRef.current = {};
      setManAssignments({});

      setUndoStack([]);
      setSelectedFieldItem(null);
      setSelectedZoneId(null);
      setZoneDraftId(null);
      setZoneDrag(null);
      setActiveLineId(null);
      setLineEditDrag(null);
    }

    // Wait until the restored state has rendered before allowing autosave.
    window.setTimeout(() => {
      activeBoardStorageKeyRef.current = storageKey;
      setBoardPersistenceReady(true);
    }, 0);
  }, [ROOM_ID, user?.id]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !user ||
      !boardPersistenceReady
    ) {
      return;
    }

    const storageKey = getBoardPersistenceKey();

    if (activeBoardStorageKeyRef.current !== storageKey) {
      return;
    }
    if (boardStorageInvalidRef.current) return;

    const snapshot: PersistedBoardState = {
      offensePlayers: (
        coachFocus === "specialTeams"
          ? standardViewSnapshotRef.current?.offense ?? readStandardViewBackup()?.offense ?? offensePlayers
          : offensePlayers
      ).map((player) => ({ ...player })),
      defensePlayers: (
        coachFocus === "specialTeams"
          ? standardViewSnapshotRef.current?.defense ?? readStandardViewBackup()?.defense ?? defensePlayers
          : defensePlayers
      ).map((player) => ({ ...player })),
      drawnLines: drawnLines.map((line) => ({ ...line })),
      routes: routes.map((route) => ({ ...route })),
      zoneAssignments: zoneAssignments.map((zone) => ({ ...zone })),
      manAssignments: { ...manAssignments },
      ballSpot,
      selectedSide,
    };

    const serializedSnapshot = JSON.stringify(snapshot);

    window.localStorage.setItem(storageKey, serializedSnapshot);

    if (boardSnapshotHasMarkup(snapshot)) {
      window.localStorage.setItem(
        getBoardBackupKey(),
        serializedSnapshot,
      );
    }

    activeBoardHadSavedSnapshotRef.current = true;
  }, [
    ROOM_ID,
    user?.id,
    boardPersistenceReady,
    offensePlayers,
    defensePlayers,
    drawnLines,
    routes,
    zoneAssignments,
    manAssignments,
    ballSpot,
    selectedSide,
    coachFocus,
  ]);

  useEffect(() => {
    if (typeof window === "undefined" || !user) return;

    const saveWorkingBoardBeforeExit = () => {
      if (boardStorageInvalidRef.current) return;
      const storageKey = getBoardPersistenceKey();

      const snapshot: PersistedBoardState = {
        offensePlayers: (
          coachFocus === "specialTeams"
            ? standardViewSnapshotRef.current?.offense ?? readStandardViewBackup()?.offense ?? offensePlayers
            : offensePlayers
        ).map((player) => ({ ...player })),
        defensePlayers: (
          coachFocus === "specialTeams"
            ? standardViewSnapshotRef.current?.defense ?? readStandardViewBackup()?.defense ?? defensePlayers
            : defensePlayers
        ).map((player) => ({ ...player })),
        drawnLines: drawnLinesRef.current.map((line) => ({ ...line })),
        routes: routesRef.current.map((route) => ({ ...route })),
        zoneAssignments: zoneAssignmentsRef.current.map((zone) => ({
          ...zone,
        })),
        manAssignments: { ...manAssignmentsRef.current },
        ballSpot,
        selectedSide,
      };

      const serializedSnapshot = JSON.stringify(snapshot);

      window.localStorage.setItem(storageKey, serializedSnapshot);

      if (boardSnapshotHasMarkup(snapshot)) {
        window.localStorage.setItem(
          getBoardBackupKey(),
          serializedSnapshot,
        );
      }
    };

    window.addEventListener("pagehide", saveWorkingBoardBeforeExit);
    window.addEventListener("beforeunload", saveWorkingBoardBeforeExit);

    return () => {
      window.removeEventListener("pagehide", saveWorkingBoardBeforeExit);
      window.removeEventListener(
        "beforeunload",
        saveWorkingBoardBeforeExit,
      );
    };
  }, [
    ROOM_ID,
    user?.id,
    offensePlayers,
    defensePlayers,
    ballSpot,
    selectedSide,
    coachFocus,
  ]);

  function clearAllBoardMarkup(options?: { broadcast?: boolean; pushUndo?: boolean }) {
    const shouldBroadcast = options?.broadcast ?? true;
    const shouldPushUndo = options?.pushUndo ?? false;

    if (shouldPushUndo) {
      pushUndoSnapshot();
    }

    drawnLinesRef.current = [];
    setDrawnLines([]);
    routesRef.current = [];
    setRoutes([]);
    zoneAssignmentsRef.current = [];
    setZoneAssignments([]);
    manAssignmentsRef.current = {};
    setManAssignments({});
    setUndoStack([]);

    setSelectedFieldItem(null);
    setSelectedZoneId(null);
    setZoneDraftId(null);
    setZoneDrag(null);
    setActiveLineId(null);
    setLineEditDrag(null);

    if (typeof window !== "undefined" && user) {
      const storageKey = getBoardPersistenceKey();
      window.localStorage.removeItem(storageKey);
      window.localStorage.removeItem(getBoardBackupKey());
      activeBoardHadSavedSnapshotRef.current = false;
    }

    if (shouldBroadcast) {
      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_BOARD_STATE",
          drawnLines: [],
          routes: [],
          zoneAssignments: [],
          manAssignments: {},
        },
      });
    }
  }

  function makeSpecialTeamsPlayer(
    id: string,
    position: string,
    side: Side,
    x: number,
    yardsFromGoal: number,
    onLOS = false,
  ): Player {
    return {
      id,
      position,
      side,
      x,
      yardsFromGoal,
      onLOS,
    };
  }

  function getSpecialTeamsAlignment(preset: SpecialTeamsPreset) {
    const fgUnit: Player[] = [
      makeSpecialTeamsPlayer("st-le", "LE", "offense", 39, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-lt", "LT", "offense", 43, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-lg", "LG", "offense", 47, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-ls", "LS", "offense", 50, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-rg", "RG", "offense", 53, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-rt", "RT", "offense", 57, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-re", "RE", "offense", 61, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-lw", "LW", "offense", 36, LOS_YARDS + 2.25, false),
      makeSpecialTeamsPlayer("st-rw", "RW", "offense", 64, LOS_YARDS + 2.25, false),
      makeSpecialTeamsPlayer("st-h", "H", "offense", 50, LOS_YARDS + 7),
      makeSpecialTeamsPlayer("st-k", "K", "offense", 42, LOS_YARDS + 10.5),
    ];

    const fgBlock: Player[] = [
      makeSpecialTeamsPlayer("std-1", "E", "defense", 34, LOS_YARDS - 1, true),
      makeSpecialTeamsPlayer("std-2", "R", "defense", 38, LOS_YARDS - 1, true),
      makeSpecialTeamsPlayer("std-3", "T", "defense", 42, LOS_YARDS - 1, true),
      makeSpecialTeamsPlayer("std-4", "T", "defense", 46, LOS_YARDS - 1, true),
      makeSpecialTeamsPlayer("std-5", "N", "defense", 50, LOS_YARDS - 1, true),
      makeSpecialTeamsPlayer("std-6", "T", "defense", 54, LOS_YARDS - 1, true),
      makeSpecialTeamsPlayer("std-7", "T", "defense", 58, LOS_YARDS - 1, true),
      makeSpecialTeamsPlayer("std-8", "R", "defense", 62, LOS_YARDS - 1, true),
      makeSpecialTeamsPlayer("std-9", "E", "defense", 66, LOS_YARDS - 1, true),
      makeSpecialTeamsPlayer("std-10", "J", "defense", 44, LOS_YARDS - 4),
      makeSpecialTeamsPlayer("std-11", "R", "defense", 56, LOS_YARDS - 13),
    ];

    const puntUnit: Player[] = [
      makeSpecialTeamsPlayer("st-gun-l", "GUN", "offense", 8, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-lt", "LT", "offense", 36, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-lg", "LG", "offense", 43, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-ls", "LS", "offense", 50, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-rg", "RG", "offense", 57, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-rt", "RT", "offense", 64, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-gun-r", "GUN", "offense", 92, LOS_YARDS, true),
      makeSpecialTeamsPlayer("st-wl", "W", "offense", 39, LOS_YARDS + 4),
      makeSpecialTeamsPlayer("st-wr", "W", "offense", 61, LOS_YARDS + 4),
      makeSpecialTeamsPlayer("st-up", "UP", "offense", 50, LOS_YARDS + 8),
      makeSpecialTeamsPlayer("st-p", "P", "offense", 50, LOS_YARDS + 16),
    ];

    const puntReturn: Player[] = [
      makeSpecialTeamsPlayer("std-1", "C", "defense", 8, LOS_YARDS - 2),
      makeSpecialTeamsPlayer("std-2", "E", "defense", 34, LOS_YARDS - 2, true),
      makeSpecialTeamsPlayer("std-3", "T", "defense", 42, LOS_YARDS - 2, true),
      makeSpecialTeamsPlayer("std-4", "N", "defense", 50, LOS_YARDS - 2, true),
      makeSpecialTeamsPlayer("std-5", "T", "defense", 58, LOS_YARDS - 2, true),
      makeSpecialTeamsPlayer("std-6", "E", "defense", 66, LOS_YARDS - 2, true),
      makeSpecialTeamsPlayer("std-7", "C", "defense", 92, LOS_YARDS - 2),
      makeSpecialTeamsPlayer("std-8", "H", "defense", 27, LOS_YARDS - 6),
      makeSpecialTeamsPlayer("std-9", "H", "defense", 73, LOS_YARDS - 6),
      makeSpecialTeamsPlayer("std-10", "S", "defense", 50, LOS_YARDS - 11),
      makeSpecialTeamsPlayer("std-11", "PR", "defense", 50, LOS_YARDS - 23),
    ];

    const puntSafe: Player[] = [
      makeSpecialTeamsPlayer("std-1", "C", "defense", 8, LOS_YARDS - 2),
      makeSpecialTeamsPlayer("std-2", "E", "defense", 35, LOS_YARDS - 2),
      makeSpecialTeamsPlayer("std-3", "T", "defense", 43, LOS_YARDS - 2),
      makeSpecialTeamsPlayer("std-4", "N", "defense", 50, LOS_YARDS - 2),
      makeSpecialTeamsPlayer("std-5", "T", "defense", 57, LOS_YARDS - 2),
      makeSpecialTeamsPlayer("std-6", "E", "defense", 65, LOS_YARDS - 2),
      makeSpecialTeamsPlayer("std-7", "C", "defense", 92, LOS_YARDS - 2),
      makeSpecialTeamsPlayer("std-8", "LB", "defense", 35, LOS_YARDS - 7),
      makeSpecialTeamsPlayer("std-9", "LB", "defense", 65, LOS_YARDS - 7),
      makeSpecialTeamsPlayer("std-10", "S", "defense", 50, LOS_YARDS - 12),
      makeSpecialTeamsPlayer("std-11", "PR", "defense", 50, LOS_YARDS - 23),
    ];

    // Kickoff and Kick Return adapt to the selected football format.
    // Nebraska 8-man and 6-man use an 80-yard field; 11-man and 9-man
    // keep the standard 100-yard full-field view.
    const rule = kickoffRuleForTemplate(fieldTemplate);
    const isShortField =
      fieldTemplate === "highschool" &&
      (footballTeamSize === "8man" ||
        footballTeamSize === "6man" ||
        (footballTeamSize === "9man" && nineManFieldLength === "80"));
    const playableYards = isShortField ? 80 : 100;
    const playerCount =
      footballTeamSize === "6man"
        ? 6
        : footballTeamSize === "8man"
          ? 8
          : footballTeamSize === "9man"
            ? 9
            : 11;

    const effectiveKickSpot = isShortField ? 40 : rule.kickSpot;
    const effectiveCoverageLine = isShortField
      ? Math.min(playableYards - 2, effectiveKickSpot + 2)
      : rule.coverageLine;
    // Traditional free-kick receiving restraining line is 10 yards toward
    // the receiving goal line from the kick spot. Yard coordinates decrease
    // in that direction. NFL dynamic kickoff is built separately below.
    const effectiveReceiveLine = Math.max(0, effectiveKickSpot - 10);

    const balancedXs = (count: number) =>
      Array.from({ length: count }, (_, index) => {
        if (count === 1) return 50;
        return 8 + (84 * index) / (count - 1);
      });

    const makeTraditionalKickoff = () => {
      const coverageCount = Math.max(1, playerCount - 1);
      const xs =
        playerCount === 11
          ? [8, 17, 26, 35, 44, 56, 65, 74, 83, 92]
          : playerCount === 9
            ? [8, 20, 32, 43, 57, 68, 80, 92]
            : balancedXs(coverageCount);
      const coverage = xs.map((x, index) =>
        makeSpecialTeamsPlayer(
          `ko-${index + 1}`,
          String(index + 1),
          "offense",
          x,
          effectiveCoverageLine,
          true,
        ),
      );

      coverage.push(
        makeSpecialTeamsPlayer(
          "ko-k",
          "K",
          "offense",
          50,
          Math.min(playableYards - 2, effectiveKickSpot + 4.5),
        ),
      );

      return coverage;
    };

    const makeTraditionalReturn = () => {
      if (playerCount === 6) {
        return [
          makeSpecialTeamsPlayer("kr-1", "F1", "defense", 16, effectiveReceiveLine),
          makeSpecialTeamsPlayer("kr-2", "F2", "defense", 50, effectiveReceiveLine),
          makeSpecialTeamsPlayer("kr-3", "F3", "defense", 84, effectiveReceiveLine),
          makeSpecialTeamsPlayer("kr-4", "B1", "defense", 32, 22),
          makeSpecialTeamsPlayer("kr-5", "B2", "defense", 68, 22),
          makeSpecialTeamsPlayer("kr-6", "KR", "defense", 50, 7),
        ];
      }

      if (playerCount === 8) {
        return [
          makeSpecialTeamsPlayer("kr-1", "F1", "defense", 12, effectiveReceiveLine),
          makeSpecialTeamsPlayer("kr-2", "F2", "defense", 37, effectiveReceiveLine),
          makeSpecialTeamsPlayer("kr-3", "F3", "defense", 63, effectiveReceiveLine),
          makeSpecialTeamsPlayer("kr-4", "F4", "defense", 88, effectiveReceiveLine),
          makeSpecialTeamsPlayer("kr-5", "B1", "defense", 23, 22),
          makeSpecialTeamsPlayer("kr-6", "B2", "defense", 50, 22),
          makeSpecialTeamsPlayer("kr-7", "B3", "defense", 77, 22),
          makeSpecialTeamsPlayer("kr-8", "KR", "defense", 50, 7),
        ];
      }

      if (playerCount === 9) {
        const secondLevelY = playableYards === 80 ? 22 : 28;
        const returnerY = playableYards === 80 ? 7 : 8;

        return [
          makeSpecialTeamsPlayer("kr-1", "F1", "defense", 10, effectiveReceiveLine),
          makeSpecialTeamsPlayer("kr-2", "F2", "defense", 30, effectiveReceiveLine),
          makeSpecialTeamsPlayer("kr-3", "F3", "defense", 50, effectiveReceiveLine),
          makeSpecialTeamsPlayer("kr-4", "F4", "defense", 70, effectiveReceiveLine),
          makeSpecialTeamsPlayer("kr-5", "F5", "defense", 90, effectiveReceiveLine),
          makeSpecialTeamsPlayer("kr-6", "B1", "defense", 24, secondLevelY),
          makeSpecialTeamsPlayer("kr-7", "B2", "defense", 50, secondLevelY),
          makeSpecialTeamsPlayer("kr-8", "B3", "defense", 76, secondLevelY),
          makeSpecialTeamsPlayer("kr-9", "KR", "defense", 50, returnerY),
        ];
      }

      const frontY = effectiveReceiveLine;
      const secondY = playableYards === 80 ? 20 : 28;
      const deepY = playableYards === 80 ? 7 : 9;

      return [
        makeSpecialTeamsPlayer("kr-1", "F1", "defense", 10, frontY),
        makeSpecialTeamsPlayer("kr-2", "F2", "defense", 30, frontY),
        makeSpecialTeamsPlayer("kr-3", "F3", "defense", 50, frontY),
        makeSpecialTeamsPlayer("kr-4", "F4", "defense", 70, frontY),
        makeSpecialTeamsPlayer("kr-5", "F5", "defense", 90, frontY),
        makeSpecialTeamsPlayer("kr-6", "B1", "defense", 18, secondY),
        makeSpecialTeamsPlayer("kr-7", "B2", "defense", 39, secondY),
        makeSpecialTeamsPlayer("kr-8", "B3", "defense", 61, secondY),
        makeSpecialTeamsPlayer("kr-9", "B4", "defense", 82, secondY),
        makeSpecialTeamsPlayer("kr-10", "KR", "defense", 38, deepY),
        makeSpecialTeamsPlayer("kr-11", "KR", "defense", 62, deepY),
      ];
    };

    const kickoffUnit: Player[] =
      rule.dynamic && footballTeamSize === "11man"
        ? [
            makeSpecialTeamsPlayer("ko-1", "1", "offense", 7, 40, true),
            makeSpecialTeamsPlayer("ko-2", "2", "offense", 16, 40, true),
            makeSpecialTeamsPlayer("ko-3", "3", "offense", 25, 40, true),
            makeSpecialTeamsPlayer("ko-4", "4", "offense", 34, 40, true),
            makeSpecialTeamsPlayer("ko-5", "5", "offense", 43, 40, true),
            makeSpecialTeamsPlayer("ko-6", "6", "offense", 57, 40, true),
            makeSpecialTeamsPlayer("ko-7", "7", "offense", 66, 40, true),
            makeSpecialTeamsPlayer("ko-8", "8", "offense", 75, 40, true),
            makeSpecialTeamsPlayer("ko-9", "9", "offense", 84, 40, true),
            makeSpecialTeamsPlayer("ko-10", "10", "offense", 93, 40, true),
            makeSpecialTeamsPlayer("ko-k", "K", "offense", 50, 69),
          ]
        : makeTraditionalKickoff();

    const kickoffReturn: Player[] =
      rule.dynamic && footballTeamSize === "11man"
        ? [
            makeSpecialTeamsPlayer("kr-1", "L1", "defense", 8, 35),
            makeSpecialTeamsPlayer("kr-2", "L2", "defense", 22, 35),
            makeSpecialTeamsPlayer("kr-3", "L3", "defense", 36, 35),
            makeSpecialTeamsPlayer("kr-4", "M", "defense", 50, 35),
            makeSpecialTeamsPlayer("kr-5", "R3", "defense", 64, 35),
            makeSpecialTeamsPlayer("kr-6", "R2", "defense", 78, 35),
            makeSpecialTeamsPlayer("kr-7", "R1", "defense", 92, 35),
            makeSpecialTeamsPlayer("kr-8", "U1", "defense", 36, 32),
            makeSpecialTeamsPlayer("kr-9", "U2", "defense", 64, 32),
            makeSpecialTeamsPlayer("kr-10", "KR", "defense", 38, 10),
            makeSpecialTeamsPlayer("kr-11", "KR", "defense", 62, 10),
          ]
        : makeTraditionalReturn();

    const formatPlayerCount =
      footballTeamSize === "6man"
        ? 6
        : footballTeamSize === "8man"
          ? 8
          : footballTeamSize === "9man"
            ? 9
            : 11;

    const pickById = (players: Player[], ids: string[]) =>
      ids
        .map((id) => players.find((player) => player.id === id))
        .filter((player): player is Player => Boolean(player))
        .slice(0, formatPlayerCount)
        .map((player) => ({ ...player }));

    const balancedSubset = (
      players: Player[],
      count: number,
      preserveIds: string[] = [],
    ) => {
      if (players.length <= count) {
        return players.map((player) => ({ ...player }));
      }

      const preserved = preserveIds
        .map((id) => players.find((player) => player.id === id))
        .filter((player): player is Player => Boolean(player));

      const preservedIds = new Set(preserved.map((player) => player.id));
      const candidates = players
        .filter((player) => !preservedIds.has(player.id))
        .slice()
        .sort((a, b) => a.x - b.x);

      const needed = Math.max(0, count - preserved.length);
      const selected: Player[] = [];

      if (needed === 1 && candidates.length) {
        selected.push(candidates[Math.floor(candidates.length / 2)]);
      } else if (needed > 1) {
        for (let index = 0; index < needed; index++) {
          const candidateIndex = Math.round(
            (index * (candidates.length - 1)) / (needed - 1),
          );
          const candidate = candidates[candidateIndex];
          if (candidate && !selected.some((item) => item.id === candidate.id)) {
            selected.push(candidate);
          }
        }
      }

      return [...selected, ...preserved]
        .slice(0, count)
        .map((player) => ({ ...player }));
    };

    // FG/PAT keeps a compact protection front with wing players OFF the line.
    // The reduced-player formats use a smaller legal-player-count shell.
    const fgSelection =
      formatPlayerCount === 11
        ? fgUnit
        : formatPlayerCount === 9
          ? pickById(fgUnit, [
              "st-lt", "st-lg", "st-ls", "st-rg", "st-rt",
              "st-lw", "st-rw", "st-h", "st-k",
            ])
          : formatPlayerCount === 8
            ? pickById(fgUnit, [
                "st-lt", "st-lg", "st-ls", "st-rg",
                "st-lw", "st-rw", "st-h", "st-k",
              ])
            : pickById(fgUnit, [
                "st-lg", "st-ls", "st-rg", "st-rw", "st-h", "st-k",
              ]);

    // Keep wings tucked just outside the OUTERMOST front player of each
    // selected format (not at fixed, overly-wide 11-man positions).
    const frontPlayers = fgSelection.filter((p) => p.onLOS);
    const leftEdge = Math.min(...frontPlayers.map((p) => p.x));
    const rightEdge = Math.max(...frontPlayers.map((p) => p.x));
    const formattedFgUnit = fgSelection.map((player) => {
      if (player.id === "st-lw") {
        return { ...player, x: leftEdge - 3, yardsFromGoal: LOS_YARDS + 2.25, onLOS: false };
      }
      if (player.id === "st-rw") {
        return { ...player, x: rightEdge + 3, yardsFromGoal: LOS_YARDS + 2.25, onLOS: false };
      }
      return player;
    });

    const formattedFgBlock = balancedSubset(
      fgBlock,
      formatPlayerCount,
      formatPlayerCount >= 8 ? ["std-11"] : [],
    );

    const formattedPuntUnit =
      formatPlayerCount === 11
        ? puntUnit
        : formatPlayerCount === 9
          ? pickById(puntUnit, [
              "st-gun-l",
              "st-lt",
              "st-lg",
              "st-ls",
              "st-rg",
              "st-rt",
              "st-gun-r",
              "st-up",
              "st-p",
            ])
          : formatPlayerCount === 8
            ? pickById(puntUnit, [
                "st-gun-l",
                "st-lt",
                "st-lg",
                "st-ls",
                "st-rg",
                "st-rt",
                "st-gun-r",
                "st-p",
              ])
            : pickById(puntUnit, [
                "st-gun-l",
                "st-lg",
                "st-ls",
                "st-rg",
                "st-gun-r",
                "st-p",
              ]);

    const formattedPuntReturn = balancedSubset(
      puntReturn,
      formatPlayerCount,
      ["std-11"],
    );

    const formattedPuntSafe = balancedSubset(
      puntSafe,
      formatPlayerCount,
      ["std-11"],
    );

    if (preset === "FG") {
      return {
        offense: formattedFgUnit,
        defense: formattedFgBlock,
      };
    }

    if (preset === "FG Block") {
      return {
        offense: formattedFgUnit,
        defense: formattedFgBlock,
      };
    }

    if (preset === "Punt") {
      return {
        offense: formattedPuntUnit,
        defense: formattedPuntSafe,
      };
    }

    if (preset === "Punt Return") {
      return {
        offense: formattedPuntUnit,
        defense: formattedPuntReturn,
      };
    }

    return {
      offense: kickoffUnit.slice(0, formatPlayerCount),
      defense: kickoffReturn.slice(0, formatPlayerCount),
    };
  }

  useEffect(() => {
    if (
      !boardPersistenceReady ||
      !footballTeamSizeHydrated ||
      !formationsHydrated ||
      coachFocus === "specialTeams" ||
      isSpecialTeamsLineup(offensePlayers)
    ) return;

    const standard = {
      offense: offensePlayers.map((player) => ({ ...player })),
      defense: defensePlayers.map((player) => ({ ...player })),
      middleOffense: middleOffensePlayersRef.current.map((player) => ({ ...player })),
      middleDefense: middleDefensePlayersRef.current.map((player) => ({ ...player })),
      ballSpot,
      selectedPlayId,
      selectedPlayFormationId,
      activePlaybookBuildId,
    };
    standardViewSnapshotRef.current = standard;
    try {
      window.localStorage.setItem(
        getStandardViewBackupKey(),
        JSON.stringify(standard),
      );
    } catch (error) {
      console.warn("CoachBoard could not back up the normal lineup:", error);
    }
  }, [
    coachFocus, offensePlayers, defensePlayers, ballSpot,
    selectedPlayId, selectedPlayFormationId, activePlaybookBuildId,
    boardPersistenceReady, footballTeamSizeHydrated, formationsHydrated,
    ROOM_ID, user?.id,
  ]);

  function loadSpecialTeamsPreset(preset: SpecialTeamsPreset) {
    const alignment = getSpecialTeamsAlignment(preset);
    const nextOffense = alignment.offense.map((player) => ({ ...player }));
    const nextDefense = alignment.defense.map((player) => ({ ...player }));
    const returnOrBlock =
      preset === "FG Block" ||
      preset === "Punt Return" ||
      preset === "Kickoff Return";

    middleOffensePlayersRef.current = nextOffense.map((player) => ({
      ...player,
    }));
    middleDefensePlayersRef.current = nextDefense.map((player) => ({
      ...player,
    }));

    setSpecialTeamsPreset(preset);
    setBallSpot("middle");
    setOffensePlayers(nextOffense);
    setDefensePlayers(nextDefense);
    setSelectedSide(returnOrBlock ? "defense" : "offense");
    setSelectedPlayerId(
      (returnOrBlock ? nextDefense[0]?.id : nextOffense[0]?.id) ?? "",
    );
    setActivePanelTab("player");
    setSelectedPlayId("");
    setSelectedPlayFormationId("");
    setActivePlaybookBuildId("");

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_SPECIAL_TEAMS_PRESET",
        specialTeamsPreset: preset,
      },
    });

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_BALL_SPOT",
        ballSpot: "middle",
      },
    });

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_OFFENSE_PLAYERS",
        offensePlayers: nextOffense,
      },
    });

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_DEFENSE_PLAYERS",
        defensePlayers: nextDefense,
      },
    });
  }

  function applyCoachFocus(nextFocus: CoachFocus) {
    const previousFocus = coachFocus;
    // Remember the actual offense/defense formation BEFORE the Special Teams
    // preset replaces both player arrays. Keep the same snapshot when moving
    // among FG, Punt and Kickoff presets.
    if (nextFocus === "specialTeams" && previousFocus !== "specialTeams") {
      if (isSpecialTeamsLineup(offensePlayers)) {
        standardViewSnapshotRef.current =
          standardViewSnapshotRef.current ?? readStandardViewBackup();
      } else {
      standardViewSnapshotRef.current = {
        offense: offensePlayers.map((player) => ({ ...player })),
        defense: defensePlayers.map((player) => ({ ...player })),
        middleOffense: middleOffensePlayersRef.current.map((player) => ({
          ...player,
        })),
        middleDefense: middleDefensePlayersRef.current.map((player) => ({
          ...player,
        })),
        ballSpot,
        selectedPlayId,
        selectedPlayFormationId,
        activePlaybookBuildId,
      };
      }
      // Save BEFORE the Special Teams preset has a chance to overwrite the
      // normal arrays. This backup is intentionally separate from ST players.
      if (standardViewSnapshotRef.current && boardPersistenceReady) {
        try {
          window.localStorage.setItem(
            getStandardViewBackupKey(),
            JSON.stringify(standardViewSnapshotRef.current),
          );
        } catch (error) {
          console.warn("Unable to preserve normal formation before Special Teams:", error);
        }
      }
    }

    // A view change does not clear routes, drawings, or zone assignments.
    setCoachFocus(nextFocus);

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_COACH_FOCUS",
        coachFocus: nextFocus,
      },
    });

    if (previousFocus === "specialTeams" && nextFocus !== "specialTeams") {
      // Restore the ordinary formation rather than leaving the special-teams
      // unit on the offensive/defensive field. The fallback also handles a
      // page opened directly in Special Teams with no prior normal snapshot.
      const saved =
        standardViewSnapshotRef.current ?? readStandardViewBackup();
      const nextOffense = (
        saved?.offense ?? getDefaultOffensePlayers(footballTeamSize)
      ).map((player) => ({ ...player }));
      const nextDefense = (
        saved?.defense ?? getDefaultDefensePlayers(footballTeamSize)
      ).map((player) => ({ ...player }));

      middleOffensePlayersRef.current = (
        saved?.middleOffense ?? nextOffense
      ).map((player) => ({ ...player }));
      middleDefensePlayersRef.current = (
        saved?.middleDefense ?? nextDefense
      ).map((player) => ({ ...player }));

      setOffensePlayers(nextOffense);
      setDefensePlayers(nextDefense);
      setBallSpot(saved?.ballSpot ?? "middle");
      setSelectedPlayId(saved?.selectedPlayId ?? "");
      setSelectedPlayFormationId(saved?.selectedPlayFormationId ?? "");
      setSelectedPresetDropdownId(saved?.selectedPlayFormationId ?? "");
      setActivePlaybookBuildId(saved?.activePlaybookBuildId ?? "");
      setSelectedFieldItem(null);
      setSelectedZoneId(null);
      setActiveLineId(null);

      // Broadcast the restored board as well as the focus change so other
      // coaches in the Gameday Room don't keep seeing special-teams players.
      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_OFFENSE_PLAYERS",
          offensePlayers: nextOffense,
        },
      });
      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_DEFENSE_PLAYERS",
          defensePlayers: nextDefense,
        },
      });
      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_BALL_SPOT",
          ballSpot: saved?.ballSpot ?? "middle",
        },
      });

      if (nextFocus === "defense") {
        setSelectedSide("defense");
        setSelectedPlayerId(nextDefense[0]?.id ?? "d1");
        setActivePanelTab("defense");
      } else {
        setSelectedSide("offense");
        setSelectedPlayerId(nextOffense[0]?.id ?? "x");
        setActivePanelTab("player");
      }
      return;
    }

    if (nextFocus === "defense") {
      const firstDefender =
        defensePlayers[0]?.id ??
        getDefaultDefensePlayers(footballTeamSize)[0]?.id ??
        "d1";
      setSelectedSide("defense");
      setSelectedPlayerId(firstDefender);
      setActivePanelTab("defense");
    } else if (nextFocus === "offense") {
      const firstOffender =
        offensePlayers[0]?.id ??
        getDefaultOffensePlayers(footballTeamSize)[0]?.id ??
        "x";
      setSelectedSide("offense");
      setSelectedPlayerId(firstOffender);
      setActivePanelTab("player");
    } else if (nextFocus === "specialTeams") {
      loadSpecialTeamsPreset(specialTeamsPreset);
    } else {
      setActivePanelTab("player");
    }
  }

  function applyFootballTeamSize(nextSize: FootballTeamSize) {
    const nextOffense = getDefaultOffensePlayers(nextSize);
    const nextDefense = getDefaultDefensePlayers(nextSize);
    // A saved 11-man lineup must never reappear on a 9-, 8-, or 6-man field.
    standardViewSnapshotRef.current = null;
    const nextSelectedPlayerId =
      coachFocus === "defense"
        ? (nextDefense[0]?.id ?? "d1")
        : (nextOffense[0]?.id ?? "x");
    const nextSelectedSide = coachFocus === "defense" ? "defense" : "offense";
    const nextActivePanelTab = coachFocus === "defense" ? "defense" : "player";


    setFootballTeamSize(nextSize);
    setOffensePlayers(nextOffense);
    setDefensePlayers(nextDefense);
    setSelectedPlayerId(nextSelectedPlayerId);
    setSelectedSide(nextSelectedSide);
    setActivePanelTab(nextActivePanelTab);
    setSelectedPlayId("");
    setSelectedPlayFormationId("");
    setBallSpot("middle");
    setRoutes([]);
    setDrawnLines([]);

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_TEAM_SETUP",
        footballTeamSize: nextSize,
        offensePlayers: nextOffense,
        defensePlayers: nextDefense,
        selectedPlayerId: nextSelectedPlayerId,
        selectedSide: nextSelectedSide,
        activePanelTab: nextActivePanelTab,
        ballSpot: "middle",
        routes: [],
        drawnLines: [],
      },
    });
  }

  const losTop = `${
    specialTeamsUsesExpandedField
      ? specialTeamsFieldYFromYards(activeLosYards)
      : fieldYFromYards(activeLosYards)
  }%`;

  // Field orientation stays normal. In Defensive Focus, only the players flip
  // around the active LOS: offense is above the LOS, defense is below it.
  const offenseOnLOSTop = isDefensiveFocusView
    ? `calc(${fieldYFromYards(activeLosYards)}% - ${playerPx / 2}px)`
    : `calc(${fieldYFromYards(activeLosYards)}% + ${playerPx / 2}px)`;

  const defenseOnLOSTop = isDefensiveFocusView
    ? `calc(${fieldYFromYards(clampPlayableYards(activeLosYards + 1))}% + ${
        playerPx / 2
      }px)`
    : `calc(${fieldYFromYards(clampPlayableYards(activeLosYards - 1))}% - ${
        playerPx / 2
      }px)`;

  const playerHalfPct =
    fieldPixelHeight > 0 ? (playerPx / 2 / fieldPixelHeight) * 100 : 0;

  // Only regular middle-ball views need this legacy-coordinate correction.
  // Hash positions and all special-teams presets already use field coordinates.
  const shouldCenterMiddleBoard = coachFocus !== "specialTeams" && ballSpot === "middle";
  const boardDisplayX = (x: number) => shouldCenterMiddleBoard ? middleBoardDisplayX(x) : x;
  const boardStoredX = (x: number) => shouldCenterMiddleBoard ? middleBoardStoredX(x) : x;
  const boardDisplayPoint = (point: FieldPoint): FieldPoint => ({
    ...point,
    x: boardDisplayX(point.x),
  });

  function fieldPointFromClient(
    clientX: number,
    clientY: number,
  ): FieldPoint | null {
    if (!fieldRef.current) return null;
    const rect = fieldRef.current.getBoundingClientRect();
    const screenY = Math.max(
      0,
      Math.min(100, ((clientY - rect.top) / rect.height) * 100),
    );
    const screenYards = specialTeamsUsesExpandedField
      ? specialTeamsYardsFromPercentY(screenY)
      : yardsFromPercentY(screenY);
    const canonicalYards = canonicalYardsFromDisplay(screenYards);
    return {
      x: boardStoredX(Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100))),
      y: specialTeamsUsesExpandedField
        ? specialTeamsFieldYFromYards(canonicalYards)
        : fieldYFromYards(canonicalYards),
    };
  }

  function screenPointFromClient(
    clientX: number,
    clientY: number,
  ): FieldPoint | null {
    if (!fieldRef.current) return null;
    const rect = fieldRef.current.getBoundingClientRect();
    return {
      x: boardStoredX(Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100))),
      y: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)),
    };
  }

  // FG/PAT wings sit a step behind the tight end of the protection front.
  // On-LOS players render their centers half an icon behind the scrimmage line;
  // the wings must use that SAME center baseline, otherwise their ~2-yard
  // backfield offset gets visually cancelled and they appear on the LOS.
  function isFieldGoalWing(player: Player) {
    return (
      coachFocus === "specialTeams" &&
      (specialTeamsPreset === "FG" || specialTeamsPreset === "FG Block") &&
      player.side === "offense" &&
      (player.id === "st-lw" || player.id === "st-rw")
    );
  }

  const fgWingIconOffsetPx =
    playerPx / 2 + (fieldFullscreen ? visualPlayerPx / 4 : 0);
  const fgWingIconOffsetPct =
    fieldPixelHeight > 0 ? (fgWingIconOffsetPx / fieldPixelHeight) * 100 : 0;

  function visiblePlayerPoint(player: Player): FieldPoint {
    if (isFieldGoalWing(player)) {
      return {
        x: player.x,
        y: fieldDisplayYFromYards(player.yardsFromGoal) + fgWingIconOffsetPct,
      };
    }

    if (specialTeamsUsesExpandedField) {
      return {
        x: player.x,
        y: fieldDisplayYFromYards(player.yardsFromGoal),
      };
    }

    if (player.onLOS && player.side === "offense") {
      return {
        x: player.x,
        y: isDefensiveFocusView
          ? fieldYFromYards(activeLosYards) - playerHalfPct
          : fieldYFromYards(activeLosYards) + playerHalfPct,
      };
    }

    if (player.onLOS && player.side === "defense") {
      return {
        x: player.x,
        y: isDefensiveFocusView
          ? fieldYFromYards(clampPlayableYards(activeLosYards + 1)) +
            playerHalfPct
          : fieldYFromYards(clampPlayableYards(activeLosYards - 1)) -
            playerHalfPct,
      };
    }

    return {
      x: player.x,
      y: fieldDisplayYFromYards(player.yardsFromGoal),
    };
  }

  function playerTop(player: Player) {
    if (isFieldGoalWing(player)) {
      return `calc(${fieldDisplayYFromYards(player.yardsFromGoal)}% + ${fgWingIconOffsetPx}px)`;
    }

    if (specialTeamsUsesExpandedField) {
      return `${fieldDisplayYFromYards(player.yardsFromGoal)}%`;
    }

    if (player.onLOS && player.side === "offense") return offenseOnLOSTop;
    if (player.onLOS && player.side === "defense") return defenseOnLOSTop;
    return `${fieldDisplayYFromYards(player.yardsFromGoal)}%`;
  }

  function closestPlayerTo(
    point: FieldPoint,
    max = 5.5,
  ): { point: FieldPoint; distance: number; player: Player } | null {
    let closest: {
      point: FieldPoint;
      distance: number;
      player: Player;
    } | null = null;

    for (const player of [...offensePlayers, ...defensePlayers]) {
      const playerPoint = visiblePlayerPoint(player);
      const distance = Math.hypot(
        playerPoint.x - point.x,
        playerPoint.y - point.y,
      );

      if (distance <= max && (!closest || distance < closest.distance)) {
        closest = { point: playerPoint, distance, player };
      }
    }

    return closest;
  }

  function anchoredDrawingPoints(line: DrawLine, linePlayer: Player | null) {
    if (!linePlayer || !line.points.length) return line.points;

    const currentAnchor = visiblePlayerPoint(linePlayer);
    const savedAnchor = line.anchorStart ?? displayPoint(line.points[0]);
    const deltaX = currentAnchor.x - savedAnchor.x;
    const deltaY = currentAnchor.y - savedAnchor.y;

    return line.points.map((point) => ({
      x: point.x + deltaX,
      y: point.y + deltaY,
    }));
  }

  function nearestRenderedPointIndex(
    points: FieldPoint[],
    pointer: FieldPoint,
  ) {
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;

    points.forEach((point, index) => {
      const distance = Math.hypot(point.x - pointer.x, point.y - pointer.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });

    return bestIndex;
  }

  function startLineEdit(
    line: DrawLine,
    renderedPoints: FieldPoint[],
    clientX: number,
    clientY: number,
  ) {
    const pointer = screenPointFromClient(clientX, clientY);
    if (!pointer || renderedPoints.length < 2) return;

    pushUndoSnapshot();
    setSelectedFieldItem({ type: "drawnLine", id: line.id });
    setLineEditDrag({
      lineId: line.id,
      startPointer: pointer,
      originalPoints: line.points.map((point) => ({ ...point })),
      renderedPoints: renderedPoints.map((point) => ({ ...point })),
      grabIndex: nearestRenderedPointIndex(renderedPoints, pointer),
    });
  }

  function updateLineEdit(clientX: number, clientY: number) {
    if (!lineEditDrag) return;

    const pointer = screenPointFromClient(clientX, clientY);
    if (!pointer) return;

    const deltaX = pointer.x - lineEditDrag.startPointer.x;
    const screenDeltaY = pointer.y - lineEditDrag.startPointer.y;
    const deltaY = isDefensiveFocusView ? -screenDeltaY : screenDeltaY;

    const pointCount = lineEditDrag.originalPoints.length;
    const influenceRadius = Math.max(2, Math.round(pointCount * 0.22));

    setDrawnLines((current) =>
      current.map((line) => {
        if (line.id !== lineEditDrag.lineId) return line;

        const adjusted = lineEditDrag.originalPoints.map((point, index) => {
          const indexDistance = Math.abs(index - lineEditDrag.grabIndex);
          if (indexDistance > influenceRadius) return point;

          // Smooth falloff makes the grabbed area bend naturally instead of
          // creating a sharp spike at one control point.
          const normalized = indexDistance / (influenceRadius + 1);
          const weight = Math.cos(normalized * Math.PI * 0.5) ** 2;

          return {
            x: Math.max(0, Math.min(100, point.x + deltaX * weight)),
            y: Math.max(0, Math.min(100, point.y + deltaY * weight)),
          };
        });

        return {
          ...line,
          points:
            line.mode === "curve"
              ? chaikinSmoothPoints(adjusted, 1)
              : adjusted,
        };
      }),
    );
  }

  function finalizeLineEdit() {
    if (!lineEditDrag) return;

    setDrawnLines((current) => {
      const next = current.map((line) => {
        if (line.id !== lineEditDrag.lineId) return line;

        return {
          ...line,
          points:
            line.mode === "curve"
              ? cleanCurvedDrawnPoints(line.points)
              : cleanDrawnPoints(line.points),
        };
      });

      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_DRAWN_LINES",
          drawnLines: next,
        },
      });

      return next;
    });

    setLineEditDrag(null);
  }

  function startDrawing(clientX: number, clientY: number) {
    const point = fieldPointFromClient(clientX, clientY);
    if (!point) return;

    // Snap the start of every drawn line to the closest player when the coach
    // begins drawing near a player. This works for solid, dotted, and block lines.
    const closestPlayerMatch = closestPlayerTo(point, 5.5);
    const snappedStart = closestPlayerMatch ? closestPlayerMatch.point : point;
    const drawingPlayer = closestPlayerMatch
      ? closestPlayerMatch.player
      : selectedPlayer;
    const drawingColor = getDefaultPlayerColor(
      drawingPlayer,
      fieldBlackWhiteMode,
      teamBranding
    );

    pushUndoSnapshot();
    setSelectedFieldItem(null);

    const id = crypto.randomUUID();
    setDrawnLines((lines) => [
      ...lines,
      {
        id,
        style: drawingStyle,
        mode: drawingMode,
        points: [snappedStart],
        playerId: drawingPlayer?.id,
        anchorStart: snappedStart,
        color: drawingColor,
      },
    ]);
    setActiveLineId(id);
  }

  function applyZoneAssignmentsLocally(
    nextZones: CustomZoneAssignment[],
  ) {
    zoneAssignmentsRef.current = nextZones.map((zone) => ({ ...zone }));
    setZoneAssignments(zoneAssignmentsRef.current);
  }

  function broadcastZoneAssignments(
    nextZones: CustomZoneAssignment[] = zoneAssignmentsRef.current,
  ) {
    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_ZONES",
        zoneAssignments: nextZones.map((zone) => ({ ...zone })),
      },
    });
  }

  function sendCompleteBoardState(targetClientId: string) {
    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_BOARD_STATE",
        targetClientId,
        sourceClientId: realtimeClientIdRef.current,
        drawnLines: drawnLinesRef.current.map((line) => ({ ...line })),
        routes: routesRef.current.map((route) => ({ ...route })),
        zoneAssignments: zoneAssignmentsRef.current.map((zone) => ({
          ...zone,
        })),
        manAssignments: { ...manAssignmentsRef.current },
      },
    });
  }

  function requestCompleteBoardState() {
    initialBoardStateReceivedRef.current = false;

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "REQUEST_BOARD_STATE",
        requestingClientId: realtimeClientIdRef.current,
      },
    });
  }

  function startZoneCircle(clientX: number, clientY: number) {
    const point = screenPointFromClient(clientX, clientY);
    if (!point) return;

    const selectedDefender =
      selectedSide === "defense"
        ? defensePlayers.find((player) => player.id === selectedPlayerId)
        : (defensePlayers.find((player) => player.id === manAssignDefenderId) ??
          defensePlayers[0]);

    if (!selectedDefender) return;

    pushUndoSnapshot();

    const zoneId = crypto.randomUUID();
    const nextZones = [
      ...zoneAssignmentsRef.current.map((zone) => ({ ...zone })),
      {
        id: zoneId,
        defenderId: selectedDefender.id,
        x: point.x,
        y: point.y,
        radius: 2.5,
      },
    ];

    setSelectedFieldItem({ type: "zone", id: zoneId });
    setSelectedZoneId(zoneId);
    setZoneDraftId(zoneId);

    // Update the live ref immediately so the very next pointermove cannot
    // accidentally use the pre-click zone list.
    applyZoneAssignmentsLocally(nextZones);

    // Send the creation immediately so collaborators see the circle as soon
    // as the coach starts drawing it.
    broadcastZoneAssignments(nextZones);
  }

  function updateZoneDraft(clientX: number, clientY: number) {
    if (!zoneDraftId) return;

    const point = screenPointFromClient(clientX, clientY);
    if (!point) return;

    const nextZones = zoneAssignmentsRef.current.map((zone) => {
      if (zone.id !== zoneDraftId) return { ...zone };

      const nextRadius = Math.hypot(point.x - zone.x, point.y - zone.y);

      return {
        ...zone,
        radius: Math.max(2.5, Math.min(22, nextRadius)),
      };
    });

    applyZoneAssignmentsLocally(nextZones);

    // Broadcast live resize updates. The ref prevents old/stale frames from
    // replacing a just-created circle.
    broadcastZoneAssignments(nextZones);
  }

  function finalizeZoneDraft() {
    if (!zoneDraftId) return;

    setZoneDraftId(null);

    // Always send one final authoritative snapshot on pointer-up. This makes
    // the finished circle reliable even if an intermediate realtime packet
    // was dropped or arrived out of order.
    broadcastZoneAssignments(zoneAssignmentsRef.current);
  }

  function startZoneDrag(
    zone: CustomZoneAssignment,
    clientX: number,
    clientY: number,
  ) {
    const point = screenPointFromClient(clientX, clientY);
    if (!point) return;

    pushUndoSnapshot();
    setSelectedZoneId(zone.id);
    setSelectedFieldItem({ type: "zone", id: zone.id });
    setZoneDraftId(null);
    setZoneDrag({
      id: zone.id,
      offsetX: zone.x - point.x,
      offsetY: zone.y - point.y,
    });
  }

  function updateZoneDrag(clientX: number, clientY: number) {
    if (!zoneDrag) return;

    const point = screenPointFromClient(clientX, clientY);
    if (!point) return;

    const nextZones = zoneAssignmentsRef.current.map((zone) => {
      if (zone.id !== zoneDrag.id) return { ...zone };

      return {
        ...zone,
        x: Math.max(0, Math.min(100, point.x + zoneDrag.offsetX)),
        y: Math.max(0, Math.min(100, point.y + zoneDrag.offsetY)),
      };
    });

    applyZoneAssignmentsLocally(nextZones);

    // Keep the other screen moving with the drag instead of only updating
    // the local screen.
    broadcastZoneAssignments(nextZones);
  }

  function finalizeZoneDrag() {
    if (!zoneDrag) return;

    setZoneDrag(null);

    // Final authoritative position.
    broadcastZoneAssignments(zoneAssignmentsRef.current);
  }

  function updateDrawing(clientX: number, clientY: number) {
    if (!activeLineId) return;
    const point = fieldPointFromClient(clientX, clientY);
    if (!point) return;

    setDrawnLines((lines) =>
      lines.map((line) => {
        if (line.id !== activeLineId) return line;

        const last = line.points[line.points.length - 1];

        // Block lines need extra control because the T-cap can feel jumpy.
        // Very small movement increments let the coach aim the T-end more precisely.
        const minPointDistance = 0.65;

        if (Math.hypot(point.x - last.x, point.y - last.y) < minPointDistance)
          return line;

        return { ...line, points: [...line.points, point] };
      }),
    );
  }

  function finalizeDrawing() {
    if (!activeLineId) return;

    const lineToFinish = drawnLines.find((line) => line.id === activeLineId);
    if (!lineToFinish) return;

    const cleanup =
      lineToFinish.mode === "curve" ? cleanCurvedDrawnPoints : cleanDrawnPoints;

    const finishedLine: DrawLine = {
      ...lineToFinish,
      points: cleanup(lineToFinish.points),
    };

    const nextLines = drawnLines.map((line) =>
      line.id === activeLineId ? finishedLine : line,
    );

    setDrawnLines(nextLines);

    if (realtimeChannelRef.current) {
      realtimeChannelRef.current.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_DRAWN_LINES",
          drawnLines: nextLines,
        },
      });
    }

    setActiveLineId(null);
  }

  function enforceLegalOffenseFormation(players: Player[]) {
    let updated = players.map((p) => ({ ...p }));

    // 1) Offensive line must stay on the LOS.
    updated = updated.map((p) =>
      offenseMustBeOnLOS(p)
        ? { ...p, yardsFromGoal: OFFENSE_ON_LOS_YARDS, onLOS: true }
        : p,
    );

    // 2) Nobody on offense can cross onto the defensive side of the LOS.
    updated = updated.map((p) => {
      if (p.onLOS) return { ...p, yardsFromGoal: OFFENSE_ON_LOS_YARDS };
      return {
        ...p,
        yardsFromGoal: Math.max(
          p.yardsFromGoal,
          OFFENSE_ON_LOS_YARDS + BACKFIELD_MIN_DEPTH,
        ),
      };
    });

    // 3) Full formation legality: at least 7 on the LOS = no more than 4 in the backfield.
    // If there are too many in the backfield, move the closest eligible players onto the LOS.
    const backfieldPlayers = updated.filter((p) => !p.onLOS);
    if (backfieldPlayers.length > MAX_OFFENSE_BACKFIELD) {
      const needToMoveOnLOS = backfieldPlayers.length - MAX_OFFENSE_BACKFIELD;
      const candidates = backfieldPlayers
        .filter((p) => offenseCanBeOnLOS(p))
        .sort(
          (a, b) =>
            Math.abs(a.yardsFromGoal - OFFENSE_ON_LOS_YARDS) -
            Math.abs(b.yardsFromGoal - OFFENSE_ON_LOS_YARDS),
        )
        .slice(0, needToMoveOnLOS)
        .map((p) => p.id);

      updated = updated.map((p) =>
        candidates.includes(p.id)
          ? { ...p, yardsFromGoal: OFFENSE_ON_LOS_YARDS, onLOS: true }
          : p,
      );
    }

    return updated;
  }

  function clearPlayerLongPressTimer() {
    if (playerLongPressTimerRef.current !== null) {
      window.clearTimeout(playerLongPressTimerRef.current);
      playerLongPressTimerRef.current = null;
    }
  }

  function beginPlayerLongPress(
    playerId: string,
    side: Side,
    pointerId: number,
    clientX: number,
    clientY: number,
  ) {
    clearPlayerLongPressTimer();

    playerLongPressActivatedRef.current = false;
    suppressNextPlayerClickRef.current = false;
    playerLongPressStartRef.current = {
      playerId,
      side,
      pointerId,
      x: clientX,
      y: clientY,
    };

    playerLongPressTimerRef.current = window.setTimeout(() => {
      const pending = playerLongPressStartRef.current;
      if (!pending || pending.pointerId !== pointerId) return;

      playerLongPressActivatedRef.current = true;
      suppressNextPlayerClickRef.current = true;

      setSelectedFieldItem(null);
      setSelectedPlayerId(playerId);
      setSelectedSide(side);
      setTool("Move");
      setDraggingId(playerId);
      setDraggingSide(side);
    }, 350);
  }

  function updatePlayerLongPress(clientX: number, clientY: number) {
    const pending = playerLongPressStartRef.current;
    if (!pending || playerLongPressActivatedRef.current) return;

    const movedDistance = Math.hypot(
      clientX - pending.x,
      clientY - pending.y,
    );

    if (movedDistance > 10) {
      clearPlayerLongPressTimer();
      playerLongPressStartRef.current = null;

      // In Draw mode, movement before the hold threshold means the coach
      // intended to draw from the player. Start at the original press point
      // so quick move/draw transitions feel natural.
      if (tool === "Draw") {
        startDrawing(pending.x, pending.y);
        updateDrawing(clientX, clientY);
      }
    }
  }

  function finishPlayerLongPress() {
    clearPlayerLongPressTimer();
    playerLongPressStartRef.current = null;
    playerLongPressActivatedRef.current = false;
  }

  function updateDraggedPlayer(clientX: number, clientY: number) {
    if (!fieldRef.current || !draggingId || !draggingSide) return;

    const rect = fieldRef.current.getBoundingClientRect();
    const x = Math.max(
      4,
      Math.min(96, boardStoredX(((clientX - rect.left) / rect.width) * 100)),
    );
    const screenPercentY = Math.max(
      0,
      Math.min(100, ((clientY - rect.top) / rect.height) * 100),
    );
    const rawYards = canonicalYardsFromDisplay(
      specialTeamsUsesExpandedField
        ? specialTeamsYardsFromPercentY(screenPercentY)
        : yardsFromPercentY(screenPercentY),
    );

    if (draggingSide === "offense") {
      setOffensePlayers((players) => {
        const moved = players.map((p) => {
          if (p.id !== draggingId) return p;

          const draggingFieldGoalWing = isFieldGoalWing(p);
          const canAlignOnLOS =
            !draggingFieldGoalWing && offenseCanBeOnLOS(p);
          const nextOnLOS =
            canAlignOnLOS && Math.abs(rawYards - LOS_YARDS) < 2.6;

          // The FG wing icon has a deliberate half-icon visual anchor offset;
          // subtract that amount when dragging so its center follows the cursor.
          const wingAdjustedYards = draggingFieldGoalWing
            ? rawYards -
              (fgWingIconOffsetPct / 100) * FIELD_VISIBLE_YARDS
            : rawYards;
          const nextYards = nextOnLOS
            ? OFFENSE_ON_LOS_YARDS
            : draggingFieldGoalWing
              ? Math.max(OFFENSE_ON_LOS_YARDS + BACKFIELD_MIN_DEPTH, wingAdjustedYards)
              : rawYards;

          return { ...p, x, yardsFromGoal: nextYards, onLOS: nextOnLOS };
        });

        const nextPlayers = specialTeamsUsesExpandedField
          ? moved
          : enforceLegalOffenseFormation(moved);

        realtimeChannelRef.current?.send({
          type: "broadcast",
          event: "board-event",
          payload: {
            type: "SET_OFFENSE_PLAYERS",
            offensePlayers: nextPlayers,
          },
        });

        return nextPlayers;
      });
    }

    if (draggingSide === "defense") {
      setDefensePlayers((players) => {
        const nextPlayers = players.map((p) =>
          p.id === draggingId
            ? {
                ...p,
                x,
                yardsFromGoal: rawYards,
                onLOS: Math.abs(rawYards - LOS_YARDS) < 2.2,
              }
            : p,
        );

        realtimeChannelRef.current?.send({
          type: "broadcast",
          event: "board-event",
          payload: {
            type: "SET_DEFENSE_PLAYERS",
            defensePlayers: nextPlayers,
          },
        });

        return nextPlayers;
      });
    }
  }

  function applyRoute() {
    if (selectedSide !== "offense") return;
    pushUndoSnapshot();
    setSelectedFieldItem({ type: "route", id: selectedPlayer.id });
    const nextRoutes = [
      ...routes.filter((r) => r.playerId !== selectedPlayer.id),
      {
        playerId: selectedPlayer.id,
        routeType,
        breakDepth,
        finishDepth,
        color: getDefaultPlayerColor(
          selectedPlayer,
          fieldBlackWhiteMode,
          teamBranding
        ),
      },
    ];

    setRoutes(nextRoutes);

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_ROUTES",
        routes: nextRoutes,
      },
    });
  }

  function updateSelectedPlayerLabel(value: string) {
    const label = value.toUpperCase();
    if (selectedSide === "offense")
      setOffensePlayers((players) =>
        players.map((p) =>
          p.id === selectedPlayerId ? { ...p, position: label } : p,
        ),
      );
    else
      setDefensePlayers((players) =>
        players.map((p) =>
          p.id === selectedPlayerId ? { ...p, position: label } : p,
        ),
      );
  }

  function updateSelectedPlayerColor(color: string) {
    if (selectedSide === "offense") {
      const nextPlayers = offensePlayers.map((p) =>
        p.id === selectedPlayerId ? { ...p, color } : p,
      );

      setOffensePlayers(nextPlayers);

      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_OFFENSE_PLAYERS",
          offensePlayers: nextPlayers,
        },
      });
    } else {
      const nextPlayers = defensePlayers.map((p) =>
        p.id === selectedPlayerId ? { ...p, color } : p,
      );

      applyDefensePlayers(nextPlayers);

      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_DEFENSE_PLAYERS",
          defensePlayers: nextPlayers,
        },
      });
    }
  }

  function applyTechnique(tech: Technique) {
    if (selectedSide !== "defense") return;

    const nextPlayers = defensePlayers.map((p) =>
      p.id === selectedPlayerId
        ? {
            ...p,
            x: getTechniqueX(tech, p.x),
            yardsFromGoal: LOS_YARDS - 1,
            onLOS: true,
          }
        : p,
    );

    setDefensePlayers(nextPlayers);

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_DEFENSE_PLAYERS",
        defensePlayers: nextPlayers,
      },
    });
  }

  function makeD(
    id: string,
    position: string,
    x: number,
    y: number,
    onLOS = false,
  ): Player {
    return {
      id,
      position,
      side: "defense",
      x,
      yardsFromGoal: Math.max(0, Math.min(50, y)),
      onLOS,
    };
  }

  function applyDefensePlayers(nextPlayers: Player[]) {
    setDefensePlayers(nextPlayers);

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_DEFENSE_PLAYERS",
        defensePlayers: nextPlayers,
      },
    });
  }

  function applyDefensePresetPlayers(middlePlayers: Player[]) {
    const activeHash =
      FIELD_HASH_PRESETS[fieldTemplate] ??
      FIELD_HASH_PRESETS[DEFAULT_FIELD_TEMPLATE];

    const savedMiddlePlayers = middlePlayers.map((player) => ({
      ...player,
    }));

    middleDefensePlayersRef.current = savedMiddlePlayers;

    const shiftedPlayers = positionDefenseForBallSpot(
      savedMiddlePlayers,
      ballSpot,
      activeHash,
    );

    applyDefensePlayers(shiftedPlayers);
  }

  function loadDefensePreset(preset: DefensePreset) {
    if (footballTeamSize !== "11man") return;
    setSelectedDefenseFront(preset);
    if (preset === "4-3 Over")
      applyDefensePresetPlayers([
        makeD("d1", "CB", 10, LOS_YARDS - 7),
        makeD("d2", "FS", 50, LOS_YARDS - 12),
        makeD("d3", "SS", 74, LOS_YARDS - 8),
        makeD("d4", "CB", 90, LOS_YARDS - 7),
        makeD("d5", "S", 34, LOS_YARDS - 4.5),
        makeD("d6", "M", 54, LOS_YARDS - 4.5),
        makeD("d7", "W", 70, LOS_YARDS - 4.5),
        makeD("d8", "DE", 45, LOS_YARDS - 1, true),
        makeD("d9", "DT", 50, LOS_YARDS - 1, true),
        makeD("d10", "DT", 58, LOS_YARDS - 1, true),
        makeD("d11", "DE", 63, LOS_YARDS - 1, true),
      ]);
    if (preset === "4-3 Under")
      applyDefensePresetPlayers([
        makeD("d1", "CB", 10, LOS_YARDS - 7),
        makeD("d2", "FS", 50, LOS_YARDS - 12),
        makeD("d3", "SS", 30, LOS_YARDS - 8),
        makeD("d4", "CB", 90, LOS_YARDS - 7),
        makeD("d5", "S", 70, LOS_YARDS - 4.5),
        makeD("d6", "M", 54, LOS_YARDS - 4.5),
        makeD("d7", "W", 34, LOS_YARDS - 4.5),
        makeD("d8", "DE", 45, LOS_YARDS - 1, true),
        makeD("d9", "DT", 50, LOS_YARDS - 1, true),
        makeD("d10", "DT", 58, LOS_YARDS - 1, true),
        makeD("d11", "DE", 63, LOS_YARDS - 1, true),
      ]);
    if (preset === "3-4 Base")
      applyDefensePresetPlayers([
        makeD("d1", "CB", 10, LOS_YARDS - 7),
        makeD("d2", "FS", 50, LOS_YARDS - 12),
        makeD("d3", "SS", 74, LOS_YARDS - 8),
        makeD("d4", "CB", 90, LOS_YARDS - 7),
        makeD("d5", "OLB", 36, LOS_YARDS - 4),
        makeD("d6", "ILB", 48, LOS_YARDS - 4.5),
        makeD("d7", "ILB", 60, LOS_YARDS - 4.5),
        makeD("d8", "OLB", 72, LOS_YARDS - 4),
        makeD("d9", "DE", 47, LOS_YARDS - 1, true),
        makeD("d10", "N", 54, LOS_YARDS - 1, true),
        makeD("d11", "DE", 61, LOS_YARDS - 1, true),
      ]);
    if (preset === "4-2-5")
      applyDefensePresetPlayers([
        makeD("d1", "CB", 10, LOS_YARDS - 7),
        makeD("d2", "FS", 50, LOS_YARDS - 12),
        makeD("d3", "SS", 66, LOS_YARDS - 8),
        makeD("d4", "NICK", 80, LOS_YARDS - 6),
        makeD("d5", "CB", 90, LOS_YARDS - 7),
        makeD("d6", "LB", 48, LOS_YARDS - 4.5),
        makeD("d7", "LB", 60, LOS_YARDS - 4.5),
        makeD("d8", "DE", 45, LOS_YARDS - 1, true),
        makeD("d9", "DT", 50, LOS_YARDS - 1, true),
        makeD("d10", "DT", 58, LOS_YARDS - 1, true),
        makeD("d11", "DE", 63, LOS_YARDS - 1, true),
      ]);
    if (preset === "3-3 Stack")
      applyDefensePresetPlayers([
        makeD("d1", "CB", 10, LOS_YARDS - 7),
        makeD("d2", "FS", 50, LOS_YARDS - 12),
        makeD("d3", "SS", 74, LOS_YARDS - 8),
        makeD("d4", "CB", 90, LOS_YARDS - 7),
        makeD("d5", "OLB", 47, LOS_YARDS - 4.5),
        makeD("d6", "M", 54, LOS_YARDS - 4.5),
        makeD("d7", "OLB", 61, LOS_YARDS - 4.5),
        makeD("d8", "DE", 47, LOS_YARDS - 1, true),
        makeD("d9", "N", 54, LOS_YARDS - 1, true),
        makeD("d10", "DE", 61, LOS_YARDS - 1, true),
        makeD("d11", "ROV", 30, LOS_YARDS - 6),
      ]);
    if (preset === "Bear")
      applyDefensePresetPlayers([
        // Bear = 5-man front + 3 linebackers + 3 defensive backs.
        // This keeps both edges on the LOS instead of accidentally leaving the front short.
        makeD("d1", "CB", 10, LOS_YARDS - 7),
        makeD("d2", "FS", 50, LOS_YARDS - 12),
        makeD("d3", "CB", 90, LOS_YARDS - 7),
        makeD("d4", "DE", 65, LOS_YARDS - 1, true),
        makeD("d5", "S", 38, LOS_YARDS - 4.5),
        makeD("d6", "M", 54, LOS_YARDS - 5),
        makeD("d7", "W", 70, LOS_YARDS - 4.5),
        makeD("d8", "DE", 43, LOS_YARDS - 1, true),
        makeD("d9", "DT", 49, LOS_YARDS - 1, true),
        makeD("d10", "N", 54, LOS_YARDS - 1, true),
        makeD("d11", "DT", 59, LOS_YARDS - 1, true),
      ]);
    if (preset === "3-5")
      applyDefensePresetPlayers([
        // 3-5 = 3 down linemen + 5 linebackers + 3 defensive backs.
        // The previous version only had two true down linemen; this restores the full 3-man front.
        makeD("d1", "CB", 10, LOS_YARDS - 7),
        makeD("d2", "FS", 50, LOS_YARDS - 12),
        makeD("d3", "CB", 90, LOS_YARDS - 7),
        makeD("d4", "OLB", 34, LOS_YARDS - 4.5),
        makeD("d5", "ILB", 44, LOS_YARDS - 4.5),
        makeD("d6", "M", 54, LOS_YARDS - 5),
        makeD("d7", "ILB", 64, LOS_YARDS - 4.5),
        makeD("d8", "OLB", 74, LOS_YARDS - 4.5),
        makeD("d9", "DE", 47, LOS_YARDS - 1, true),
        makeD("d10", "N", 54, LOS_YARDS - 1, true),
        makeD("d11", "DE", 61, LOS_YARDS - 1, true),
      ]);
    if (preset === "Nickel")
      applyDefensePresetPlayers([
        makeD("d1", "CB", 10, LOS_YARDS - 7),
        makeD("d2", "FS", 42, LOS_YARDS - 12),
        makeD("d3", "SS", 62, LOS_YARDS - 12),
        makeD("d4", "NICK", 78, LOS_YARDS - 6),
        makeD("d5", "CB", 90, LOS_YARDS - 7),
        makeD("d6", "LB", 48, LOS_YARDS - 4.5),
        makeD("d7", "LB", 60, LOS_YARDS - 4.5),
        makeD("d8", "DE", 45, LOS_YARDS - 1, true),
        makeD("d9", "DT", 50, LOS_YARDS - 1, true),
        makeD("d10", "DT", 58, LOS_YARDS - 1, true),
        makeD("d11", "DE", 63, LOS_YARDS - 1, true),
      ]);
    if (preset === "Dime")
      applyDefensePresetPlayers([
        makeD("d1", "CB", 10, LOS_YARDS - 7),
        makeD("d2", "FS", 42, LOS_YARDS - 12),
        makeD("d3", "SS", 62, LOS_YARDS - 12),
        makeD("d4", "NB", 32, LOS_YARDS - 7),
        makeD("d5", "NB", 76, LOS_YARDS - 7),
        makeD("d6", "CB", 90, LOS_YARDS - 7),
        makeD("d7", "LB", 54, LOS_YARDS - 4.5),
        makeD("d8", "DE", 45, LOS_YARDS - 1, true),
        makeD("d9", "DT", 50, LOS_YARDS - 1, true),
        makeD("d10", "DT", 58, LOS_YARDS - 1, true),
        makeD("d11", "DE", 63, LOS_YARDS - 1, true),
      ]);
    if (preset === "Goal Line")
      applyDefensePresetPlayers([
        makeD("d1", "CB", 20, LOS_YARDS - 4),
        makeD("d2", "S", 50, LOS_YARDS - 7),
        makeD("d3", "CB", 80, LOS_YARDS - 4),
        makeD("d4", "LB", 40, LOS_YARDS - 3.5),
        makeD("d5", "LB", 48, LOS_YARDS - 3.5),
        makeD("d6", "LB", 60, LOS_YARDS - 3.5),
        makeD("d7", "LB", 68, LOS_YARDS - 3.5),
        makeD("d8", "DE", 45, LOS_YARDS - 1, true),
        makeD("d9", "DT", 50, LOS_YARDS - 1, true),
        makeD("d10", "DT", 58, LOS_YARDS - 1, true),
        makeD("d11", "DE", 63, LOS_YARDS - 1, true),
      ]);
  }

  function attachManCoverage() {
    if (!manAssignDefenderId || !manAssignOffenseId) return;

    pushUndoSnapshot();

    const nextAssignments = {
      ...manAssignments,
      [manAssignDefenderId]: manAssignOffenseId,
    };

    setManAssignments(nextAssignments);
    console.log("SENDING MAN ASSIGNMENT:", nextAssignments);
    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_MAN_ASSIGNMENTS",
        manAssignments: nextAssignments,
      },
    });
  }

  function clearManCoverage(defenderId: string) {
    pushUndoSnapshot();

    const nextAssignments = { ...manAssignments };

    delete nextAssignments[defenderId];

    setManAssignments(nextAssignments);

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_MAN_ASSIGNMENTS",
        manAssignments: nextAssignments,
      },
    });
  }

  function applyDefensiveCoverage(coverage: DefensiveCoveragePreset) {
    const isSameVisibleCoverage =
      showCoverageOverlay && selectedDefensiveCoverage === coverage;
    if (isSameVisibleCoverage) {
      setShowCoverageOverlay(false);
      if (
        coverage === "Cover 0" ||
        coverage === "Cover 1" ||
        coverage === "Man Free"
      ) {
        setManAssignments({});
      }
      return;
    }

    setSelectedDefensiveCoverage(coverage);
    setShowCoverageOverlay(true);
    if (
      !(
        coverage === "Cover 0" ||
        coverage === "Cover 1" ||
        coverage === "Man Free"
      )
    ) {
      setManAssignments({});
    }
    const packageLines = showPressureOverlay
      ? buildPressureLines(selectedDefensivePressure)
      : [];
    setDrawnLines((current) => [
      ...removeDefensivePackageLines(current),
      ...packageLines,
    ]);
  }

  function applyDefensivePressure(pressure: DefensivePressurePreset) {
    const isSameVisiblePressure =
      showPressureOverlay && selectedDefensivePressure === pressure;
    if (isSameVisiblePressure || pressure === "None") {
      setSelectedDefensivePressure("None");
      setShowPressureOverlay(false);
      setDrawnLines((current) => removeDefensivePackageLines(current));
      return;
    }

    setSelectedDefensivePressure(pressure);
    setShowPressureOverlay(true);
    const packageLines = buildPressureLines(pressure);
    setDrawnLines((current) => [
      ...removeDefensivePackageLines(current),
      ...packageLines,
    ]);
  }

  function saveDefensivePackage() {
    const name = defensivePackageName.trim();
    if (!name || footballTeamSize !== "11man") return;
    const pkg: DefensivePackage = {
      id: crypto.randomUUID(),
      name,
      front: selectedDefenseFront,
      defensePlayers: defensePlayers.map((p) => ({ ...p })),
      drawnLines: drawnLines.map((line) => ({
        ...line,
        points: line.points.map((point) => ({ ...point })),
      })),
      manAssignments: { ...manAssignments },
      zoneAssignments: zoneAssignments.map((zone) => ({ ...zone })),
    };
    setSavedDefensivePackages((current) => [...current, pkg]);
    setDefensivePackageName("");
  }

  function loadDefensivePackage(id: string) {
    const pkg = savedDefensivePackages.find((item) => item.id === id);
    if (!pkg) return;

    const nextManAssignments = pkg.manAssignments ?? {};
    const nextZones = (pkg.zoneAssignments ?? []).map((zone) => ({ ...zone }));
    const nextDefensePlayers = pkg.defensePlayers.map((p) => ({ ...p }));
    const nextDrawnLines = pkg.drawnLines.map((line) => ({
      ...line,
      points: line.points.map((point) => ({ ...point })),
    }));

    setSelectedDefenseFront(pkg.front);
    setShowCoverageOverlay(false);
    setShowPressureOverlay(false);
    setManAssignments(nextManAssignments);
    setZoneAssignments(nextZones);
    applyDefensePlayers(nextDefensePlayers);
    setDrawnLines(nextDrawnLines);
    setSelectedSide("defense");
    setActivePanelTab("defense");

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_DEFENSE_PLAYERS",
        defensePlayers: nextDefensePlayers,
      },
    });

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_MAN_ASSIGNMENTS",
        manAssignments: nextManAssignments,
      },
    });

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_ZONES",
        zoneAssignments: nextZones,
      },
    });

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "board-event",
      payload: {
        type: "SET_DRAWN_LINES",
        drawnLines: nextDrawnLines,
      },
    });
  }

  function overwriteDefensivePackage(id: string) {
    setSavedDefensivePackages((current) =>
      current.map((pkg) =>
        pkg.id === id
          ? {
              ...pkg,
              front: selectedDefenseFront,
              coverage: undefined,
              pressure: undefined,
              defensePlayers: defensePlayers.map((p) => ({ ...p })),
              drawnLines: drawnLines.map((line) => ({
                ...line,
                points: line.points.map((point) => ({ ...point })),
              })),
              manAssignments: { ...manAssignments },
              zoneAssignments: zoneAssignments.map((zone) => ({ ...zone })),
            }
          : pkg,
      ),
    );
  }

  function deleteDefensivePackage(id: string) {
    setSavedDefensivePackages((current) =>
      current.filter((pkg) => pkg.id !== id),
    );
  }

  function saveCustomOffensePreset() {
    const name = customPresetName.trim();
    if (!name) return;
    const mainCount = sortedOffensePresets.filter((p) => p.isMain).length;
    setCustomOffensePresets((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        name,
        isMain: mainCount < 5,
        isSystem: false,
        ballSpot,
        middlePlayers: normalizeOffenseOnLOS(
          deriveMiddleAlignment(
            offensePlayers,
            ballSpot,
            FIELD_HASH_PRESETS[fieldTemplate] ??
              FIELD_HASH_PRESETS[DEFAULT_FIELD_TEMPLATE],
            middleOffensePlayersRef.current,
          ),
        ),
        players: normalizeOffenseOnLOS(offensePlayers),
      },
    ]);
    setCustomPresetName("");
  }

  function downloadCoachBoardBackup() {
    if (typeof window === "undefined") return;
    const storage: Record<string, string> = {};
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key?.startsWith("coachboard_")) continue;
      const value = window.localStorage.getItem(key);
      if (value !== null) storage[key] = value;
    }
    const backup = {
      format: "coachboard-browser-backup-v1",
      createdAt: new Date().toISOString(),
      origin: window.location.origin,
      storage,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `CoachBoard_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function restoreCoachBoardBackup(file: File) {
    try {
      const backup = JSON.parse(await file.text()) as {
        format?: string;
        storage?: Record<string, unknown>;
        origin?: string;
      };
      if (
        backup.format !== "coachboard-browser-backup-v1" ||
        !backup.storage || typeof backup.storage !== "object"
      ) {
        alert("This is not a CoachBoard browser backup file.");
        return;
      }
      const entries = Object.entries(backup.storage).filter(
        ([key, value]) => key.startsWith("coachboard_") && typeof value === "string",
      ) as [string, string][];
      if (!entries.length) {
        alert("The backup does not contain any CoachBoard data.");
        return;
      }
      if (
        !window.confirm(
          `Restore ${entries.length} saved CoachBoard items from this backup? ` +
            "This will overwrite matching items in this browser. " +
            "Download a backup of your current data first.",
        )
      ) return;
      entries.forEach(([key, value]) => window.localStorage.setItem(key, value));
      window.location.reload();
    } catch (error) {
      console.error("CoachBoard backup restoration failed:", error);
      alert("Could not read or restore this backup file.");
    }
  }

  function resetToSystemPresets() {
    if (!window.confirm(
      "Reset all saved formations to system defaults? This removes custom formations " +
      "from this browser. Download a CoachBoard backup first."
    )) return;
    const systemPresets = makeDefaultOffensePresets(footballTeamSize);
    setCustomOffensePresets(systemPresets);
    window.localStorage.removeItem("coachboard_custom_offense_presets");
    window.localStorage.removeItem(
      "coachboard_deleted_system_formation_ids",
    );
    window.localStorage.removeItem("coachboard_top_formation_order");
    window.localStorage.removeItem("coachboard_rank1_formation_id");
  }

  function savePlay() {
    const name = savedPlayName.trim();
    if (!name) return;

    if (!selectedPlayFormationId) {
      alert("Load or select a formation before saving this play.");
      return;
    }

    const play: SavedPlay = {
      id: crypto.randomUUID(),
      name,
      playbookId: activePlaybookBuildId || undefined,
      formationId: selectedPlayFormationId,
      ballSpot,
      middleOffensePlayers: normalizeOffenseOnLOS(
        deriveMiddleAlignment(
          offensePlayers,
          ballSpot,
          FIELD_HASH_PRESETS[fieldTemplate] ??
            FIELD_HASH_PRESETS[DEFAULT_FIELD_TEMPLATE],
          middleOffensePlayersRef.current,
        ),
      ),
      folderId: selectedLibraryFolderId,
      ownerId: user?.id,
      ownerName: getCoachDisplayName(user),
      teamCode:
        currentLibraryFolder?.shareScope === "team" ? teamCode : undefined,
      shareScope: currentLibraryFolder?.shareScope ?? "private",
      sharedWithEmails: currentLibraryFolder?.sharedWithEmails ?? [],
      offensePlayers: normalizeOffenseOnLOS(offensePlayers),
      defensePlayers: defensePlayers.map((p) => ({ ...p })),
      routes: routes.map((r) => ({ ...r })),
      drawnLines: drawnLines.map((line) => ({
        ...line,
        points: line.points.map((point) => ({ ...point })),
      })),
      preloadOnOpen: false,
    };

    setSavedPlays((current) => [...current, play]);
    setSavedPlayName("");
  }

  function loadPlay(id: string) {
    if (!id) {
      clearLoadedPlay();
      return;
    }

    const play = savedPlays.find((p) => p.id === id);
    if (!play) return;

    const nextBallSpot = play.ballSpot ?? "middle";
    const activeHash =
      FIELD_HASH_PRESETS[fieldTemplate] ??
      FIELD_HASH_PRESETS[DEFAULT_FIELD_TEMPLATE];
    const middlePlayers = normalizeOffenseOnLOS(
      (play.middleOffensePlayers ?? play.offensePlayers).map((player) => ({
        ...player,
      })),
    );
    const nextOffensePlayers = normalizeOffenseOnLOS(
      positionOffenseForBallSpot(middlePlayers, nextBallSpot, activeHash),
    );

    middleOffensePlayersRef.current = middlePlayers.map((player) => ({
      ...player,
    }));

    const loadedDefensePlayers = play.defensePlayers.map((player) => ({
      ...player,
    }));
    middleDefensePlayersRef.current = deriveMiddleDefenseAlignment(
      loadedDefensePlayers,
      nextBallSpot,
      activeHash,
    );

    setOffensePlayers(nextOffensePlayers);
    applyDefensePlayers(loadedDefensePlayers);
    setRoutes(play.routes.map((r) => ({ ...r })));
    setDrawnLines(
      play.drawnLines.map((line) => ({
        ...line,
        points: line.points.map((point) => ({ ...point })),
      })),
    );
    setSelectedPlayId(id);
    setSelectedPlayFormationId(play.formationId ?? "");
    setBallSpot(nextBallSpot);
    setActivePlaybookBuildId(play.playbookId ?? "");
    if (play.playbookId) setSelectedPlaybookId(play.playbookId);
  }

  function overwritePlay(id: string) {
    setSavedPlays((current) =>
      current.map((play) =>
        play.id === id
          ? {
              ...play,
              ballSpot,
              middleOffensePlayers: normalizeOffenseOnLOS(
                deriveMiddleAlignment(
                  offensePlayers,
                  ballSpot,
                  FIELD_HASH_PRESETS[fieldTemplate] ??
                    FIELD_HASH_PRESETS[DEFAULT_FIELD_TEMPLATE],
                  middleOffensePlayersRef.current,
                ),
              ),
              offensePlayers: normalizeOffenseOnLOS(offensePlayers),
              defensePlayers: defensePlayers.map((p) => ({ ...p })),
              routes: routes.map((r) => ({ ...r })),
              drawnLines: drawnLines.map((line) => ({
                ...line,
                points: line.points.map((point) => ({ ...point })),
              })),
            }
          : play,
      ),
    );
  }

  function renamePlay(id: string, name: string) {
    setSavedPlays((current) =>
      current.map((play) => (play.id === id ? { ...play, name } : play)),
    );
  }

  function deletePlay(id: string) {
    setSavedPlays((current) => current.filter((play) => play.id !== id));
    if (selectedPlayId === id) setSelectedPlayId("");
  }

  function setPlayPreload(id: string) {
    setSavedPlays((current) =>
      current.map((play) => ({
        ...play,
        preloadOnOpen: play.id === id ? !play.preloadOnOpen : false,
      })),
    );
  }

  function createPlayFolder(scope: "private" | "team" | "shared" = "private") {
    const name = newFolderName.trim();
    if (!name) return;

    const folder: PlayFolder = {
      id: crypto.randomUUID(),
      name,
      parentFolderId:
        selectedLibraryFolderId && selectedLibraryFolderId !== "root"
          ? selectedLibraryFolderId
          : undefined,
      ownerId: user?.id,
      ownerName: getCoachDisplayName(user),
      teamCode: scope === "team" ? teamCode : undefined,
      shareScope: scope,
      sharedWithEmails: [],
      createdAt: new Date().toISOString(),
    };

    setPlayFolders((current) => [...current, folder]);
    setSelectedLibraryFolderId(folder.id);
    setNewFolderName("");
  }

  function renamePlayFolder(id: string, name: string) {
    setPlayFolders((current) =>
      current.map((folder) =>
        folder.id === id ? { ...folder, name } : folder,
      ),
    );
  }

  function deletePlayFolder(id: string) {
    if (id === "root") return;
    const hasPlays = savedPlays.some((play) => play.folderId === id);
    const hasChildren = playFolders.some(
      (folder) => folder.parentFolderId === id,
    );

    if (
      (hasPlays || hasChildren) &&
      !confirm(
        "This folder has plays or subfolders. Move everything to My Plays and delete it?",
      )
    ) {
      return;
    }

    setSavedPlays((current) =>
      current.map((play) =>
        play.folderId === id ? { ...play, folderId: "root" } : play,
      ),
    );
    setPlayFolders((current) =>
      current
        .map((folder) =>
          folder.parentFolderId === id
            ? { ...folder, parentFolderId: undefined }
            : folder,
        )
        .filter((folder) => folder.id !== id),
    );
    setSelectedLibraryFolderId("root");
  }

  function movePlayToFolder(playId: string, folderId: string) {
    const folder = playFolders.find((item) => item.id === folderId);

    setSavedPlays((current) =>
      current.map((play) =>
        play.id === playId
          ? {
              ...play,
              folderId,
              shareScope: folder?.shareScope ?? play.shareScope ?? "private",
              teamCode:
                folder?.shareScope === "team" ? teamCode : play.teamCode,
              sharedWithEmails:
                folder?.sharedWithEmails ?? play.sharedWithEmails ?? [],
            }
          : play,
      ),
    );
  }

  function shareFolderWithEmail(folderId: string) {
    const emailToShare = libraryShareEmail.trim().toLowerCase();
    if (!emailToShare) return;

    setPlayFolders((current) =>
      current.map((folder) =>
        folder.id === folderId
          ? {
              ...folder,
              shareScope: "shared",
              sharedWithEmails: Array.from(
                new Set([...folder.sharedWithEmails, emailToShare]),
              ),
            }
          : folder,
      ),
    );

    setSavedPlays((current) =>
      current.map((play) =>
        play.folderId === folderId
          ? {
              ...play,
              shareScope: "shared",
              sharedWithEmails: Array.from(
                new Set([...(play.sharedWithEmails ?? []), emailToShare]),
              ),
            }
          : play,
      ),
    );

    setLibraryShareEmail("");
  }

  function makeFolderTeamShared(folderId: string) {
    if (!teamCode) {
      alert(
        "Join or create a Gameday Room first so CoachBoard knows which team room to share this folder with.",
      );
      return;
    }

    setPlayFolders((current) =>
      current.map((folder) =>
        folder.id === folderId
          ? { ...folder, shareScope: "team", teamCode }
          : folder,
      ),
    );

    setSavedPlays((current) =>
      current.map((play) =>
        play.folderId === folderId
          ? { ...play, shareScope: "team", teamCode }
          : play,
      ),
    );
  }

  function makeFolderPrivate(folderId: string) {
    setPlayFolders((current) =>
      current.map((folder) =>
        folder.id === folderId
          ? {
              ...folder,
              shareScope: "private",
              sharedWithEmails: [],
              teamCode: undefined,
            }
          : folder,
      ),
    );

    setSavedPlays((current) =>
      current.map((play) =>
        play.folderId === folderId
          ? {
              ...play,
              shareScope: "private",
              sharedWithEmails: [],
              teamCode: undefined,
            }
          : play,
      ),
    );
  }

  function sharePlayWithEmail(playId: string) {
    const emailToShare = libraryShareEmail.trim().toLowerCase();
    if (!emailToShare) return;

    setSavedPlays((current) =>
      current.map((play) =>
        play.id === playId
          ? {
              ...play,
              shareScope: "shared",
              sharedWithEmails: Array.from(
                new Set([...(play.sharedWithEmails ?? []), emailToShare]),
              ),
            }
          : play,
      ),
    );

    setLibraryShareEmail("");
  }

  async function syncPlayLibraryToSupabase() {
    if (!user) {
      alert("Sign in before syncing your play library.");
      return;
    }

    try {
      const folderRows = playFolders.map((folder) => ({
        id: folder.id,
        name: folder.name,
        parent_folder_id: folder.parentFolderId ?? null,
        owner_id: folder.ownerId ?? user.id,
        owner_name: folder.ownerName ?? getCoachDisplayName(user),
        team_code: folder.teamCode ?? null,
        share_scope: folder.shareScope,
        shared_with_emails: folder.sharedWithEmails,
        created_at: folder.createdAt,
      }));

      const playRows = savedPlays.map((play) => ({
        id: play.id,
        name: play.name,
        folder_id: play.folderId ?? "root",
        owner_id: play.ownerId ?? user.id,
        owner_name: play.ownerName ?? getCoachDisplayName(user),
        team_code: play.teamCode ?? null,
        share_scope: play.shareScope ?? "private",
        shared_with_emails: play.sharedWithEmails ?? [],
        play_data: play,
        updated_at: new Date().toISOString(),
      }));

      if (folderRows.length) {
        const { error } = await supabase
          .from("coachboard_play_folders")
          .upsert(folderRows);
        if (error) throw error;
      }

      if (playRows.length) {
        const { error } = await supabase
          .from("coachboard_library_plays")
          .upsert(playRows);
        if (error) throw error;
      }

      alert("Play library synced.");
    } catch (error) {
      console.error(error);
      alert(
        "Could not sync yet. Make sure the CoachBoard play library Supabase tables have been created.",
      );
    }
  }

  async function loadPlayLibraryFromSupabase() {
    if (!user) {
      alert("Sign in before loading shared plays.");
      return;
    }

    try {
      const userEmail = user.email?.toLowerCase() ?? "";

      const { data: folderData, error: folderError } = await supabase
        .from("coachboard_play_folders")
        .select("*");
      if (folderError) throw folderError;

      const { data: playData, error: playError } = await supabase
        .from("coachboard_library_plays")
        .select("*");
      if (playError) throw playError;

      const folderRows = (folderData ?? []) as SupabasePlayFolderRow[];
      const nextFolders: PlayFolder[] = folderRows
        .filter((row) => {
          const emails = (row.shared_with_emails ?? []).map((email: string) =>
            email.toLowerCase(),
          );
          return (
            row.owner_id === user.id ||
            emails.includes(userEmail) ||
            (row.share_scope === "team" && row.team_code === teamCode)
          );
        })
        .map((row) => ({
          id: row.id,
          name: row.name,
          parentFolderId: row.parent_folder_id ?? undefined,
          ownerId: row.owner_id ?? undefined,
          ownerName: row.owner_name ?? undefined,
          teamCode: row.team_code ?? undefined,
          shareScope: row.share_scope ?? "private",
          sharedWithEmails: row.shared_with_emails ?? [],
          createdAt: row.created_at ?? new Date().toISOString(),
        }));

      const visibleFolderIds = new Set(nextFolders.map((folder) => folder.id));
      const playRows = (playData ?? []) as SupabaseLibraryPlayRow[];
      const nextPlays: SavedPlay[] = playRows
        .filter((row) => {
          const emails = (row.shared_with_emails ?? []).map((email: string) =>
            email.toLowerCase(),
          );
          return (
            row.owner_id === user.id ||
            emails.includes(userEmail) ||
            (row.folder_id ? visibleFolderIds.has(row.folder_id) : false) ||
            (row.share_scope === "team" && row.team_code === teamCode)
          );
        })
        .map((row) => ({
          ...(row.play_data as SavedPlay),
          id: row.id,
          name: row.name,
          folderId: row.folder_id ?? "root",
          ownerId: row.owner_id ?? undefined,
          ownerName: row.owner_name ?? undefined,
          teamCode: row.team_code ?? undefined,
          shareScope: row.share_scope ?? "private",
          sharedWithEmails: row.shared_with_emails ?? [],
        }));

      setPlayFolders((current) => {
        const byId = new Map(current.map((folder) => [folder.id, folder]));
        nextFolders.forEach((folder) => byId.set(folder.id, folder));
        return Array.from(byId.values());
      });

      setSavedPlays((current) => {
        const byId = new Map(current.map((play) => [play.id, play]));
        nextPlays.forEach((play) => byId.set(play.id, play));
        return Array.from(byId.values());
      });
    } catch (error) {
      console.error(error);
      alert(
        "Could not load shared plays yet. Make sure the CoachBoard play library Supabase tables have been created.",
      );
    }
  }

  function clearLoadedPlay() {
    setSelectedPlayId("");
    setSelectedPlayFormationId("");
    setActivePlaybookBuildId("");
  }

  function applyBallSpot(nextSpot: BallSpot, broadcast = true) {
    const activeHash =
      FIELD_HASH_PRESETS[fieldTemplate] ??
      FIELD_HASH_PRESETS[DEFAULT_FIELD_TEMPLATE];

    const refreshedMiddleOffense = deriveMiddleAlignment(
      offensePlayers,
      ballSpot,
      activeHash,
      middleOffensePlayersRef.current,
    );

    const refreshedMiddleDefense = deriveMiddleDefenseAlignment(
      defensePlayers,
      ballSpot,
      activeHash,
    );

    middleOffensePlayersRef.current = refreshedMiddleOffense.map((player) => ({
      ...player,
    }));
    middleDefensePlayersRef.current = refreshedMiddleDefense.map((player) => ({
      ...player,
    }));

    const shiftedOffensePlayers = normalizeOffenseOnLOS(
      positionOffenseForBallSpot(
        refreshedMiddleOffense,
        nextSpot,
        activeHash,
      ),
    );

    const shiftedDefensePlayers = positionDefenseForBallSpot(
      refreshedMiddleDefense,
      nextSpot,
      activeHash,
    );

    setBallSpot(nextSpot);
    setOffensePlayers(shiftedOffensePlayers);
    setDefensePlayers(shiftedDefensePlayers);

    if (broadcast) {
      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_BALL_SPOT",
          ballSpot: nextSpot,
        },
      });

      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_OFFENSE_PLAYERS",
          offensePlayers: shiftedOffensePlayers,
        },
      });

      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_DEFENSE_PLAYERS",
          defensePlayers: shiftedDefensePlayers,
        },
      });
    }
  }

  function loadCustomOffensePreset(id: string) {
    const preset = customOffensePresets.find((p) => p.id === id);

    if (preset) {
      const activeHash =
        FIELD_HASH_PRESETS[fieldTemplate] ??
        FIELD_HASH_PRESETS[DEFAULT_FIELD_TEMPLATE];
      const middlePlayers = normalizeOffenseOnLOS(
        (preset.middlePlayers ?? preset.players).map((player) => ({
          ...player,
        })),
      );
      const nextBallSpot = preset.ballSpot ?? "middle";
      const nextPlayers = normalizeOffenseOnLOS(
        positionOffenseForBallSpot(middlePlayers, nextBallSpot, activeHash),
      );

      middleOffensePlayersRef.current = middlePlayers.map((player) => ({
        ...player,
      }));

      const refreshedMiddleDefense = deriveMiddleDefenseAlignment(
        defensePlayers,
        ballSpot,
        activeHash,
      );
      const nextDefensePlayers = positionDefenseForBallSpot(
        refreshedMiddleDefense,
        nextBallSpot,
        activeHash,
      );
      middleDefensePlayersRef.current = refreshedMiddleDefense.map((player) => ({
        ...player,
      }));

      // Formation click is authoritative: it always opens the selected
      // offensive formation, including from Defense or Special Teams.
      if (coachFocus !== "offense") {
        setCoachFocus("offense");
        realtimeChannelRef.current?.send({
          type: "broadcast",
          event: "board-event",
          payload: { type: "SET_COACH_FOCUS", coachFocus: "offense" },
        });
      }
      const standard = {
        offense: nextPlayers.map((player) => ({ ...player })),
        defense: nextDefensePlayers.map((player) => ({ ...player })),
        middleOffense: middlePlayers.map((player) => ({ ...player })),
        middleDefense: refreshedMiddleDefense.map((player) => ({ ...player })),
        ballSpot: nextBallSpot,
        selectedPlayId: "",
        selectedPlayFormationId: id,
        activePlaybookBuildId: "",
      };
      standardViewSnapshotRef.current = standard;
      // Never let a later return-from-ST event restore an outdated lineup.
      if (boardPersistenceReady) {
        try {
          window.localStorage.setItem(
            getStandardViewBackupKey(), JSON.stringify(standard),
          );
        } catch (error) {
          console.warn("Unable to back up selected formation:", error);
        }
      }
      setSelectedSide("offense");
      setSelectedPlayerId(nextPlayers[0]?.id ?? "x");
      setOffensePlayers(nextPlayers);
      setDefensePlayers(nextDefensePlayers);
      setSelectedPlayFormationId(id);
      setSelectedPresetDropdownId(id);
      setSelectedPlayId("");
      setActivePlaybookBuildId("");
      // Preserve existing whiteboard markup when changing formations.
      // Drawings, routes, zones, and assignments are only erased by Clear All.
      setBallSpot(nextBallSpot);

      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_BALL_SPOT",
          ballSpot: nextBallSpot,
        },
      });

      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_OFFENSE_PLAYERS",
          offensePlayers: nextPlayers,
        },
      });

      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_DEFENSE_PLAYERS",
          defensePlayers: nextDefensePlayers,
        },
      });

      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "board-event",
        payload: {
          type: "SET_DRAWN_LINES",
          drawnLines: [],
        },
      });
    }
  }

  function overwriteCustomOffensePreset(id: string) {
    setCustomOffensePresets((current) =>
      current.map((preset) => {
        if (preset.id !== id) return preset;
        if (preset.isSystem) return preset;
        const nextMiddlePlayers = normalizeOffenseOnLOS(
          deriveMiddleAlignment(
            offensePlayers,
            ballSpot,
            FIELD_HASH_PRESETS[fieldTemplate] ??
              FIELD_HASH_PRESETS[DEFAULT_FIELD_TEMPLATE],
            middleOffensePlayersRef.current,
          ),
        );
        middleOffensePlayersRef.current = nextMiddlePlayers.map((player) => ({
          ...player,
        }));

        return {
          ...preset,
          ballSpot,
          middlePlayers: nextMiddlePlayers,
          players: normalizeOffenseOnLOS(offensePlayers),
        };
      }),
    );
  }

  function deleteCustomOffensePreset(id: string) {
    const presetToDelete = customOffensePresets.find(
      (preset) => preset.id === id,
    );
    if (!presetToDelete) return;

    if (presetToDelete.isSystem) {
      try {
        const saved = window.localStorage.getItem(
          "coachboard_deleted_system_formation_ids",
        );
        const parsed = saved ? JSON.parse(saved) : [];
        const deletedIds = Array.isArray(parsed)
          ? parsed.filter((value): value is string => typeof value === "string")
          : [];

        if (!deletedIds.includes(id)) {
          window.localStorage.setItem(
            "coachboard_deleted_system_formation_ids",
            JSON.stringify([...deletedIds, id]),
          );
        }
      } catch {
        window.localStorage.setItem(
          "coachboard_deleted_system_formation_ids",
          JSON.stringify([id]),
        );
      }
    }

    setCustomOffensePresets((current) => {
      const next = current.filter((preset) => preset.id !== id);
      persistFormationRanking(next);
      return next;
    });

    // Remove the deleted formation from any playbooks that referenced it.
    setPlaybooks((current) =>
      current.map((book) => {
        const nextFormationConcepts = {
          ...(book.formationConcepts ?? {}),
        };
        delete nextFormationConcepts[id];

        return {
          ...book,
          formationIds: book.formationIds.filter(
            (formationId) => formationId !== id,
          ),
          formationConcepts: nextFormationConcepts,
        };
      }),
    );

    if (selectedPlayFormationId === id) {
      setSelectedPlayFormationId("");
      setSelectedPresetDropdownId("");
      setSelectedPlayId("");
      setRoutes([]);
      setDrawnLines([]);
    }
  }

  function renameCustomOffensePreset(id: string, name: string) {
    setCustomOffensePresets((current) =>
      current.map((preset) => {
        if (preset.id !== id) return preset;
        if (preset.isSystem) return preset;
        return { ...preset, name };
      }),
    );
  }

  function persistFormationRanking(presets: CustomOffensePreset[]) {
    const rankedIds = presets
      .filter((preset) => preset.isMain)
      .slice(0, 5)
      .map((preset) => preset.id);

    window.localStorage.setItem(
      "coachboard_top_formation_order",
      JSON.stringify(rankedIds),
    );

    if (rankedIds[0]) {
      window.localStorage.setItem(
        "coachboard_rank1_formation_id",
        rankedIds[0],
      );
    } else {
      window.localStorage.removeItem("coachboard_rank1_formation_id");
    }
  }

  function toggleMainOffensePreset(id: string) {
    setCustomOffensePresets((current) => {
      const selected = current.find((preset) => preset.id === id);
      if (!selected) return current;

      const mainPresets = current.filter((preset) => preset.isMain);
      let next: CustomOffensePreset[];

      if (selected.isMain) {
        next = current.map((preset) =>
          preset.id === id ? { ...preset, isMain: false } : preset,
        );
      } else if (mainPresets.length < 5) {
        // Newly added Top 5 formations go to the end of the ranked group.
        const selectedPreset = { ...selected, isMain: true };
        const withoutSelected = current.filter((preset) => preset.id !== id);
        const ranked = withoutSelected.filter((preset) => preset.isMain);
        const others = withoutSelected.filter((preset) => !preset.isMain);
        next = [...ranked, selectedPreset, ...others];
      } else {
        // Replace current #5 and put the newly selected formation at #5.
        const ranked = current.filter((preset) => preset.isMain).slice(0, 4);
        const fifthMainId = mainPresets[4]?.id;
        const selectedPreset = { ...selected, isMain: true };

        const others = current
          .filter(
            (preset) =>
              !ranked.some((rankedPreset) => rankedPreset.id === preset.id) &&
              preset.id !== id,
          )
          .map((preset) =>
            preset.id === fifthMainId
              ? { ...preset, isMain: false }
              : preset,
          );

        next = [...ranked, selectedPreset, ...others];
      }

      persistFormationRanking(next);
      return next;
    });
  }

  function reorderTopFive(draggedId: string, targetId: string) {
    if (draggedId === targetId) return;

    setCustomOffensePresets((current) => {
      const topFive = current.filter((p) => p.isMain).slice(0, 5);
      const others = current.filter((p) => !p.isMain);

      const fromIndex = topFive.findIndex((p) => p.id === draggedId);
      const toIndex = topFive.findIndex((p) => p.id === targetId);

      if (fromIndex === -1 || toIndex === -1) return current;

      const reordered = [...topFive];
      const [moved] = reordered.splice(fromIndex, 1);
      reordered.splice(toIndex, 0, moved);

      const next = [...reordered, ...others];
      persistFormationRanking(next);
      return next;
    });
  }

  function closestOffensivePlayerToPoint(point: FieldPoint): Player | null {
    let closestPlayer: Player | null = null;
    let closestDistance = Number.POSITIVE_INFINITY;

    offensePlayers.forEach((player) => {
      const playerPoint = visiblePlayerPoint(player);
      const distance = Math.hypot(
        playerPoint.x - point.x,
        playerPoint.y - point.y,
      );

      if (distance < closestDistance) {
        closestDistance = distance;
        closestPlayer = player;
      }
    });

    return closestPlayer;
  }

  function saveConcept() {
    const name = conceptName.trim();
    if (!name) return;

    const routeAssignments: ConceptAssignment[] = routes
      .map((route) => {
        const player = offensePlayers.find((p) => p.id === route.playerId);
        return player
          ? {
              playerLabel: player.position.toUpperCase(),
              type: "route",
              routeType: route.routeType,
              breakDepth: route.breakDepth,
              finishDepth: route.finishDepth,
            }
          : null;
      })
      .filter(Boolean) as ConceptAssignment[];

    const drawingAssignments: ConceptAssignment[] = drawnLines
      .map((line) => {
        const firstPoint = line.points[0];
        const anchorPlayer = firstPoint
          ? closestOffensivePlayerToPoint(firstPoint)
          : null;
        if (!anchorPlayer || line.points.length < 2) return null;

        const anchorPoint = visiblePlayerPoint(anchorPlayer);
        const relativePoints = line.points.map((point) => ({
          x: point.x - anchorPoint.x,
          y: point.y - anchorPoint.y,
        }));

        return {
          playerLabel: anchorPlayer.position.toUpperCase(),
          type: line.style === "block" ? "block" : "run",
          lineStyle: line.style,
          relativePoints,
        };
      })
      .filter(Boolean) as ConceptAssignment[];

    const assignments = [...routeAssignments, ...drawingAssignments];

    if (assignments.length === 0) {
      alert(
        "Add at least one route, run path, or block line before saving a concept.",
      );
      return;
    }

    setPlayConcepts((current) => [
      ...current,
      { id: crypto.randomUUID(), name, assignments },
    ]);
    setConceptName("");
  }

  function applyConcept(id: string) {
    const concept = playConcepts.find((c) => c.id === id);
    if (!concept) return;

    const mappedRoutes: RouteModel[] = concept.assignments
      .filter((assignment) => assignment.type === "route")
      .map((assignment) => {
        const player = offensePlayers.find(
          (p) =>
            p.position.toUpperCase() === assignment.playerLabel.toUpperCase(),
        );
        if (
          !player ||
          !assignment.routeType ||
          assignment.breakDepth === undefined ||
          assignment.finishDepth === undefined
        )
          return null;
        return {
          playerId: player.id,
          routeType: assignment.routeType,
          breakDepth: assignment.breakDepth,
          finishDepth: assignment.finishDepth,
        };
      })
      .filter(Boolean) as RouteModel[];

    const mappedDrawings: DrawLine[] = concept.assignments
      .filter((assignment) => assignment.type !== "route")
      .map((assignment) => {
        const player = offensePlayers.find(
          (p) =>
            p.position.toUpperCase() === assignment.playerLabel.toUpperCase(),
        );
        if (!player || !assignment.relativePoints || !assignment.lineStyle)
          return null;

        const anchorPoint = visiblePlayerPoint(player);
        return {
          id: crypto.randomUUID(),
          style: assignment.lineStyle,
          points: assignment.relativePoints.map((point) => ({
            x: anchorPoint.x + point.x,
            y: anchorPoint.y + point.y,
          })),
        };
      })
      .filter(Boolean) as DrawLine[];

    setRoutes(mappedRoutes);
    setDrawnLines(mappedDrawings);
    setSelectedConceptId(id);
  }

  function renameConcept(id: string, name: string) {
    setPlayConcepts((current) =>
      current.map((concept) =>
        concept.id === id ? { ...concept, name } : concept,
      ),
    );
  }

  function deleteConcept(id: string) {
    setPlayConcepts((current) =>
      current.filter((concept) => concept.id !== id),
    );
    if (selectedConceptId === id) setSelectedConceptId("");
  }

  function resetTeamBranding() {
    setTeamBranding(DEFAULT_TEAM_BRANDING);
    setFieldTemplate(DEFAULT_FIELD_TEMPLATE);
    applyCoachFocus(DEFAULT_COACH_FOCUS);
    applyFootballTeamSize(DEFAULT_FOOTBALL_TEAM_SIZE);
    window.localStorage.removeItem("coachboard_team_branding");
    window.localStorage.removeItem("coachboard_field_template");
    window.localStorage.removeItem("coachboard_football_team_size");
    window.localStorage.removeItem("coachboard_coach_focus");
    window.localStorage.removeItem("coachboard_special_teams_preset");
    window.localStorage.removeItem("coachboard_9man_field_length");
  }

  function createGamePlan() {
    const name = gamePlanName.trim();
    if (!name) return;

    const plan: GamePlan = {
      id: crypto.randomUUID(),
      name,
      playIds: [],
    };

    setGamePlans((current) => [...current, plan]);
    setSelectedGamePlanId(plan.id);
    setCurrentGamePlanIndex(0);
    setGamePlanName("");
  }

  function renameGamePlan(id: string, name: string) {
    setGamePlans((current) =>
      current.map((plan) => (plan.id === id ? { ...plan, name } : plan)),
    );
  }

  function deleteGamePlan(id: string) {
    setGamePlans((current) => current.filter((plan) => plan.id !== id));
    if (selectedGamePlanId === id) {
      setSelectedGamePlanId("");
      setCurrentGamePlanIndex(0);
    }
  }

  function togglePlayInGamePlan(planId: string, playId: string) {
    setGamePlans((current) =>
      current.map((plan) => {
        if (plan.id !== planId) return plan;
        const exists = plan.playIds.includes(playId);
        return {
          ...plan,
          playIds: exists
            ? plan.playIds.filter((id) => id !== playId)
            : [...plan.playIds, playId],
        };
      }),
    );
  }

  function moveGamePlanPlay(
    planId: string,
    playId: string,
    direction: "up" | "down",
  ) {
    setGamePlans((current) =>
      current.map((plan) => {
        if (plan.id !== planId) return plan;
        const index = plan.playIds.indexOf(playId);
        if (index === -1) return plan;
        const swapIndex = direction === "up" ? index - 1 : index + 1;
        if (swapIndex < 0 || swapIndex >= plan.playIds.length) return plan;
        const nextPlayIds = [...plan.playIds];
        [nextPlayIds[index], nextPlayIds[swapIndex]] = [
          nextPlayIds[swapIndex],
          nextPlayIds[index],
        ];
        return { ...plan, playIds: nextPlayIds };
      }),
    );
  }

  function loadGamePlanPlay(index: number) {
    const plan = gamePlans.find((item) => item.id === selectedGamePlanId);
    if (!plan) return;
    const playId = plan.playIds[index];
    if (!playId) return;
    setCurrentGamePlanIndex(index);
    loadPlay(playId);
  }

  function nextGamePlanPlay() {
    const plan = gamePlans.find((item) => item.id === selectedGamePlanId);
    if (!plan || plan.playIds.length === 0) return;
    const nextIndex = Math.min(
      currentGamePlanIndex + 1,
      plan.playIds.length - 1,
    );
    loadGamePlanPlay(nextIndex);
  }

  function previousGamePlanPlay() {
    const plan = gamePlans.find((item) => item.id === selectedGamePlanId);
    if (!plan || plan.playIds.length === 0) return;
    const previousIndex = Math.max(currentGamePlanIndex - 1, 0);
    loadGamePlanPlay(previousIndex);
  }

  function createPlaybook() {
    const name = playbookName.trim();
    if (!name) return;

    const playbook: Playbook = {
      id: crypto.randomUUID(),
      name,
      formationIds: [],
      formationConcepts: {},
    };

    setPlaybooks((current) => [...current, playbook]);
    setSelectedPlaybookId(playbook.id);
    setPlaybookName("");
  }

  function renamePlaybook(id: string, name: string) {
    setPlaybooks((current) =>
      current.map((book) => (book.id === id ? { ...book, name } : book)),
    );
  }

  function deletePlaybook(id: string) {
    setPlaybooks((current) => current.filter((book) => book.id !== id));
    if (selectedPlaybookId === id) setSelectedPlaybookId("");
    if (activePlaybookBuildId === id) setActivePlaybookBuildId("");
  }

  function startNewPlayFromFormation(
    playbookId: string,
    formationId: string,
  ) {
    setSelectedPlaybookId(playbookId);
    loadCustomOffensePreset(formationId);
    setActivePlaybookBuildId(playbookId);
    setSavedPlayName("");
    setShowCreatePlay(true);
    setShowPlaybooks(false);
  }

  function openPlaybookPlay(playbookId: string, playId: string) {
    setSelectedPlaybookId(playbookId);
    setActivePlaybookBuildId(playbookId);
    loadPlay(playId);
    setShowPlaybooks(false);
  }

  function applyConceptFromPlaybook(
    playbookId: string,
    formationId: string,
    conceptId: string,
  ) {
    const generated = buildConceptForFormation(formationId, conceptId);
    if (!generated) return;

    setSelectedPlaybookId(playbookId);
    setActivePlaybookBuildId(playbookId);
    setSelectedPlayFormationId(formationId);
    setSelectedPresetDropdownId(formationId);
    setSelectedPlayId("");
    setSavedPlayName("");
    setOffensePlayers(normalizeOffenseOnLOS(generated.offensePlayers));
    setRoutes(generated.routes.map((route) => ({ ...route })));
    setDrawnLines(
      generated.drawnLines.map((line) => ({
        ...line,
        points: line.points.map((point) => ({ ...point })),
      })),
    );
    setShowCreatePlay(true);
    setShowPlaybooks(false);
  }

  function toggleFormationInPlaybook(playbookId: string, formationId: string) {
    setPlaybooks((current) =>
      current.map((book) => {
        if (book.id !== playbookId) return book;
        const exists = book.formationIds.includes(formationId);
        return {
          ...book,
          formationIds: exists
            ? book.formationIds.filter((id) => id !== formationId)
            : [...book.formationIds, formationId],
          formationConcepts: book.formationConcepts ?? {},
        };
      }),
    );
  }

  function toggleConceptInFormation(
    playbookId: string,
    formationId: string,
    conceptId: string,
  ) {
    setPlaybooks((current) =>
      current.map((book) => {
        if (book.id !== playbookId) return book;
        const formationConcepts = book.formationConcepts ?? {};
        const currentConcepts = formationConcepts[formationId] ?? [];
        const exists = currentConcepts.includes(conceptId);

        return {
          ...book,
          formationConcepts: {
            ...formationConcepts,
            [formationId]: exists
              ? currentConcepts.filter((id) => id !== conceptId)
              : [...currentConcepts, conceptId],
          },
        };
      }),
    );
  }

  function buildConceptForFormation(formationId: string, conceptId: string) {
    const formation = customOffensePresets.find(
      (preset) => preset.id === formationId,
    );
    const concept = playConcepts.find((item) => item.id === conceptId);
    if (!formation || !concept) return null;

    const mappedRoutes: RouteModel[] = concept.assignments
      .filter((assignment) => assignment.type === "route")
      .map((assignment) => {
        const player = formation.players.find(
          (p) =>
            p.position.toUpperCase() === assignment.playerLabel.toUpperCase(),
        );
        if (
          !player ||
          !assignment.routeType ||
          assignment.breakDepth === undefined ||
          assignment.finishDepth === undefined
        )
          return null;
        return {
          playerId: player.id,
          routeType: assignment.routeType,
          breakDepth: assignment.breakDepth,
          finishDepth: assignment.finishDepth,
        };
      })
      .filter(Boolean) as RouteModel[];

    const mappedDrawings: DrawLine[] = concept.assignments
      .filter((assignment) => assignment.type !== "route")
      .map((assignment) => {
        const player = formation.players.find(
          (p) =>
            p.position.toUpperCase() === assignment.playerLabel.toUpperCase(),
        );
        if (!player || !assignment.relativePoints || !assignment.lineStyle)
          return null;
        const anchorPoint = visiblePlayerPoint(player);
        return {
          id: crypto.randomUUID(),
          style: assignment.lineStyle,
          points: assignment.relativePoints.map((point) => ({
            x: anchorPoint.x + point.x,
            y: anchorPoint.y + point.y,
          })),
        };
      })
      .filter(Boolean) as DrawLine[];

    return {
      id: crypto.randomUUID(),
      name: `${formation.name} - ${concept.name}`,
      playbookId: selectedPlaybookId || undefined,
      formationId,
      ballSpot,
      offensePlayers: normalizeOffenseOnLOS(formation.players),
      defensePlayers: defensePlayers.map((p) => ({ ...p })),
      routes: mappedRoutes,
      drawnLines: mappedDrawings,
      preloadOnOpen: false,
    } as SavedPlay;
  }

  function generatePlayFromConcept(formationId: string, conceptId: string) {
    const play = buildConceptForFormation(formationId, conceptId);
    if (!play) return;

    setSavedPlays((current) => {
      const alreadyExists = current.some(
        (existing) =>
          existing.formationId === formationId && existing.name === play.name,
      );
      return alreadyExists ? current : [...current, play];
    });

    setSelectedPlayId(play.id);
    setOffensePlayers(normalizeOffenseOnLOS(play.offensePlayers));
    setRoutes(play.routes.map((r) => ({ ...r })));
    setDrawnLines(
      play.drawnLines.map((line) => ({
        ...line,
        points: line.points.map((point) => ({ ...point })),
      })),
    );
  }

  function autoGeneratePlaybookPlays(playbookId: string) {
    const playbook = playbooks.find((book) => book.id === playbookId);
    if (!playbook) return;

    const playsToAdd: SavedPlay[] = [];
    playbook.formationIds.forEach((formationId) => {
      const conceptIds = playbook.formationConcepts?.[formationId] ?? [];
      conceptIds.forEach((conceptId) => {
        const play = buildConceptForFormation(formationId, conceptId);
        if (play) playsToAdd.push(play);
      });
    });

    setSavedPlays((current) => {
      const existingKeys = new Set(
        current.map((play) => `${play.formationId}|${play.name}`),
      );
      const uniqueNew = playsToAdd.filter(
        (play) => !existingKeys.has(`${play.formationId}|${play.name}`),
      );
      return [...current, ...uniqueNew];
    });
  }

  const selectedPlaybook = playbooks.find(
    (book) => book.id === selectedPlaybookId,
  );
  const activeFormation = customOffensePresets.find(
    (formation) => formation.id === selectedPlayFormationId,
  );
  useEffect(() => {
    if (!showOrganizationPanel || !organization || !user) return;
    void refreshOrganizationMembers();
  }, [showOrganizationPanel, organization?.team_id, user?.id]);

  const activeFieldHash =
    FIELD_HASH_PRESETS[fieldTemplate] ??
    FIELD_HASH_PRESETS[DEFAULT_FIELD_TEMPLATE];


  const focusedSpecialTeamsPlayableYards =
    specialTeamsUsesHighSchoolFocusedKickoff
      ? specialTeamsPlayableYards === 80
        ? 60
        : 70
      : specialTeamsPlayableYards;
  const focusedSpecialTeamsVisibleYards =
    focusedSpecialTeamsPlayableYards + 10;

  const artworkEndZonePct = specialTeamsUsesExpandedField
    ? (10 / focusedSpecialTeamsVisibleYards) * 100
    : (END_ZONE_YARDS / FIELD_VISIBLE_YARDS) * 100;
  const artworkPlayablePct = specialTeamsUsesExpandedField
    ? (focusedSpecialTeamsPlayableYards /
        focusedSpecialTeamsVisibleYards) *
      100
    : (PLAYABLE_YARDS / FIELD_VISIBLE_YARDS) * 100;
  const artworkPlayableYards = specialTeamsUsesExpandedField
    ? focusedSpecialTeamsPlayableYards
    : PLAYABLE_YARDS;
  const artworkYFromYards = (yards: number) =>
    specialTeamsUsesExpandedField
      ? specialTeamsFieldYFromYards(yards)
      : fieldYFromYards(yards);

  const fieldSurfaceColor = fieldBlackWhiteMode
    ? "#f8fafc"
    : teamBranding.secondaryColor || DEFAULT_TEAM_BRANDING.secondaryColor;
  const fieldEndZoneColor = fieldBlackWhiteMode
    ? "#ffffff"
    : teamBranding.primaryColor;
  const fieldEndZoneTextColor = fieldBlackWhiteMode
    ? "#000000"
    : teamBranding.endzoneTextColor;
  const fieldBoundaryColor = fieldBlackWhiteMode ? "#000000" : "#ffffff";
  const fieldMajorLineColor = fieldBlackWhiteMode
    ? "rgba(0,0,0,.82)"
    : "rgba(255,255,255,.78)";
  const fieldHashLineColor = fieldBlackWhiteMode
    ? "rgba(0,0,0,.9)"
    : "rgba(255,255,255,.9)";
  const fieldNumberColor = fieldBlackWhiteMode
    ? "rgba(0,0,0,.88)"
    : "rgba(255,255,255,.88)";
  function organizationRoleLabel(role: OrganizationRole) {
    if (role === "owner") return "Owner";
    if (role === "admin") return "Co-Owner";
    if (role === "coach") return "Coach";
    return "Viewer";
  }

  function organizationMemberDisplayName(
    member: CoachBoardOrganizationMember,
  ) {
    const fullName =
      member.full_name?.trim() ||
      `${member.first_name ?? ""} ${member.last_name ?? ""}`.trim();

    return fullName || member.email || "CoachBoard Member";
  }

  function canManageOrganizationMembers() {
    return organization?.role === "owner" || organization?.role === "admin";
  }

  async function refreshOrganizationMembers() {
    if (!user || !organization) return;

    setOrganizationMembersLoading(true);
    setOrganizationMembersError("");

    const { data, error } = await supabase.rpc(
      "get_coachboard_organization_members",
    );

    if (error) {
      setOrganizationMembers([]);
      setOrganizationMembersError(
        `Member list could not be loaded: ${error.message}`,
      );
      setOrganizationMembersLoading(false);
      return;
    }

    const rows: Array<{
      user_id?: unknown;
      email?: unknown;
      first_name?: unknown;
      last_name?: unknown;
      full_name?: unknown;
      role?: unknown;
      joined_at?: unknown;
    }> = Array.isArray(data)
      ? data
      : data
        ? [data]
        : [];

    setOrganizationMembers(
      rows.map((row) => ({
        user_id: String(row.user_id ?? ""),
        email: String(row.email ?? ""),
        first_name: String(row.first_name ?? ""),
        last_name: String(row.last_name ?? ""),
        full_name: String(row.full_name ?? ""),
        role:
          row.role === "owner" ||
          row.role === "admin" ||
          row.role === "viewer"
            ? row.role
            : "coach",
        joined_at: row.joined_at ? String(row.joined_at) : null,
      })),
    );

    setOrganizationMembersLoading(false);
  }

  async function changeOrganizationMemberRole(
    member: CoachBoardOrganizationMember,
    nextRole: OrganizationRole,
  ) {
    if (!organization || !canManageOrganizationMembers()) return;
    if (member.role === nextRole) return;

    const makingOwner = nextRole === "owner";
    const currentUserIsOwner = organization.role === "owner";

    if (makingOwner && !currentUserIsOwner) {
      setOrganizationMembersError(
        "Only the current owner can transfer organization ownership.",
      );
      return;
    }

    if (makingOwner) {
      const confirmed = window.confirm(
        `Transfer ownership to ${organizationMemberDisplayName(
          member,
        )}? You will become a Co-Owner after the transfer.`,
      );

      if (!confirmed) return;
    }

    setOrganizationMemberActionId(member.user_id);
    setOrganizationMembersError("");
    setOrganizationMembersMessage("");

    const { error } = await supabase.rpc(
      "set_coachboard_organization_member_role",
      {
        target_user_id: member.user_id,
        new_role: nextRole,
      },
    );

    if (error) {
      setOrganizationMembersError(error.message);
      setOrganizationMemberActionId(null);
      return;
    }

    await refreshOrganization();
    await refreshOrganizationMembers();

    setOrganizationMembersMessage(
      makingOwner
        ? "Organization ownership transferred."
        : `${organizationMemberDisplayName(member)} is now ${organizationRoleLabel(
            nextRole,
          )}.`,
    );
    setOrganizationMemberActionId(null);
  }

  async function removeOrganizationMember(
    member: CoachBoardOrganizationMember,
  ) {
    if (!organization || !canManageOrganizationMembers()) return;

    if (member.user_id === user?.id) {
      setOrganizationMembersError(
        "You cannot remove yourself from the organization here.",
      );
      return;
    }

    if (
      member.role === "owner" &&
      organization.role !== "owner"
    ) {
      setOrganizationMembersError(
        "A Co-Owner cannot remove the organization Owner.",
      );
      return;
    }

    const confirmed = window.confirm(
      `Remove ${organizationMemberDisplayName(
        member,
      )} from ${organization.team_name}? They will lose access to organization-shared CoachBoard content.`,
    );

    if (!confirmed) return;

    setOrganizationMemberActionId(member.user_id);
    setOrganizationMembersError("");
    setOrganizationMembersMessage("");

    const { error } = await supabase.rpc(
      "remove_coachboard_organization_member",
      {
        target_user_id: member.user_id,
      },
    );

    if (error) {
      setOrganizationMembersError(error.message);
      setOrganizationMemberActionId(null);
      return;
    }

    await refreshOrganizationMembers();
    setOrganizationMembersMessage(
      `${organizationMemberDisplayName(member)} was removed.`,
    );
    setOrganizationMemberActionId(null);
  }

  async function copyOrganizationInviteCode() {
    const code = organization?.invite_code;
    if (!code) return;

    try {
      await navigator.clipboard.writeText(code);
      setOrganizationCodeCopied(true);
      window.setTimeout(() => setOrganizationCodeCopied(false), 1800);
    } catch {
      window.prompt("Copy this organization code:", code);
    }
  }

  function getOrganizationInviteLink() {
    const code = organization?.invite_code;
    if (!code || typeof window === "undefined") return "";

    const url = new URL(window.location.origin);
    url.searchParams.set("invite", code);
    return url.toString();
  }

  async function copyOrganizationInviteLink() {
    const inviteLink = getOrganizationInviteLink();
    if (!inviteLink) return;

    try {
      await navigator.clipboard.writeText(inviteLink);
      setOrganizationLinkCopied(true);
      window.setTimeout(() => setOrganizationLinkCopied(false), 1800);
    } catch {
      window.prompt("Copy this organization invite link:", inviteLink);
    }
  }

  function applyOrganizationSettings(
    nextOrganization: CoachBoardOrganization | null,
  ) {
    if (!nextOrganization) return;

    const nextFootballType = FOOTBALL_TEAM_SIZE_OPTIONS[
      nextOrganization.football_type
    ]
      ? nextOrganization.football_type
      : DEFAULT_FOOTBALL_TEAM_SIZE;

    const nextFieldTemplate = FIELD_HASH_PRESETS[
      nextOrganization.field_template
    ]
      ? nextOrganization.field_template
      : DEFAULT_FIELD_TEMPLATE;

    const footballTypeChanged = nextFootballType !== footballTeamSize;

    setFieldTemplate(nextFieldTemplate);

    // IMPORTANT:
    // Organization data loads asynchronously after the page has already started.
    // Previously this function always reset the field back to the system default
    // formation, which overwrote the coach's #1 ranked formation after it loaded.
    //
    // Only reset the player count when the organization's football type actually
    // changed. If it did not change, leave the currently loaded #1 formation alone.
    if (footballTypeChanged) {
      const nextOffensePlayers = getDefaultOffensePlayers(nextFootballType);
      const nextDefensePlayers = getDefaultDefensePlayers(nextFootballType);

      setFootballTeamSize(nextFootballType);
      middleOffensePlayersRef.current = nextOffensePlayers.map((player) => ({
        ...player,
      }));
      middleDefensePlayersRef.current = nextDefensePlayers.map((player) => ({
        ...player,
      }));
      setOffensePlayers(nextOffensePlayers);
      applyDefensePlayers(nextDefensePlayers);
      setSelectedPlayerId(nextOffensePlayers[0]?.id ?? "x");
      setSelectedSide("offense");
      setSelectedPlayId("");
      setSelectedPlayFormationId("");

      // Changing football type causes the formation hydration effect to run again,
      // and that effect will then load the coach's saved #1 formation for the
      // correct player count.
      return;
    }

    // Same football type: do NOT touch offensePlayers, defensePlayers,
    // selectedPlayFormationId, routes, or drawings. The coach's #1 formation
    // remains the startup board.
    setFootballTeamSize(nextFootballType);
  }

  async function refreshOrganization() {
    if (!user) return;

    const { data, error } = await supabase.rpc(
      "get_my_coachboard_organization",
    );

    if (error) {
      setOrganizationError(error.message);
      return;
    }

    const row = Array.isArray(data) ? data[0] : data;
    const nextOrganization =
      (row as CoachBoardOrganization | undefined) ?? null;
    setOrganization(nextOrganization);
    applyOrganizationSettings(nextOrganization);
    setOrganizationChecked(true);
  }

  async function createOrganization() {
    if (!user) return;

    const cleanName = organizationName.trim();
    const seasonNumber = Number(organizationSeason);

    if (cleanName.length < 2) {
      setOrganizationError("Enter your organization or team name.");
      return;
    }

    if (
      !Number.isInteger(seasonNumber) ||
      seasonNumber < 2000 ||
      seasonNumber > 2100
    ) {
      setOrganizationError("Enter a valid season.");
      return;
    }

    setOrganizationSaving(true);
    setOrganizationError("");

    const { error } = await supabase.rpc(
      "create_coachboard_organization",
      {
        organization_name: cleanName,
        organization_season: seasonNumber,
        organization_football_type: footballTeamSize,
        organization_field_template: fieldTemplate,
      },
    );

    if (error) {
      setOrganizationError(error.message);
      setOrganizationSaving(false);
      return;
    }

    await refreshOrganization();
    setOrganizationSaving(false);
  }

  async function joinOrganization() {
    if (!user) return;

    const cleanCode = organizationInviteCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");

    if (cleanCode.length < 4) {
      setOrganizationError("Enter the organization invite code.");
      return;
    }

    setOrganizationSaving(true);
    setOrganizationError("");

    const { error } = await supabase.rpc(
      "join_coachboard_organization",
      {
        entered_invite_code: cleanCode,
      },
    );

    if (error) {
      setOrganizationError(error.message);
      setOrganizationSaving(false);
      return;
    }

    await refreshOrganization();

    if (typeof window !== "undefined") {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("invite");
      window.history.replaceState({}, "", cleanUrl.toString());
    }

    setOrganizationSaving(false);
  }

  function openCoachProfile() {
    setProfileFirstName(
      user?.user_metadata?.first_name?.trim?.() ?? "",
    );
    setProfileLastName(
      user?.user_metadata?.last_name?.trim?.() ?? "",
    );
    setProfileEmail(user?.email ?? "");
    setProfileNewPassword("");
    setProfileConfirmPassword("");
    setProfileMessage("");
    setProfileError("");
    setShowCoachProfile(true);
  }

  function closeCoachProfile() {
    if (profileSaving) return;
    setShowCoachProfile(false);
    setProfileNewPassword("");
    setProfileConfirmPassword("");
    setProfileMessage("");
    setProfileError("");
  }

  async function saveCoachProfile() {
    if (!user) return;

    const nextFirstName = profileFirstName.trim();
    const nextLastName = profileLastName.trim();
    const nextEmail = profileEmail.trim().toLowerCase();
    const nextPassword = profileNewPassword.trim();

    if (!nextFirstName) {
      setProfileError("Enter your first name.");
      return;
    }

    if (!nextEmail || !nextEmail.includes("@")) {
      setProfileError("Enter a valid email address.");
      return;
    }

    if (nextPassword && nextPassword.length < 6) {
      setProfileError("New password must be at least 6 characters.");
      return;
    }

    if (nextPassword !== profileConfirmPassword.trim()) {
      setProfileError("The new passwords do not match.");
      return;
    }

    setProfileSaving(true);
    setProfileError("");
    setProfileMessage("");

    try {
      const fullName = `${nextFirstName} ${nextLastName}`.trim();

      const profileUpdate = await supabase.auth.updateUser({
        data: {
          ...user.user_metadata,
          first_name: nextFirstName,
          last_name: nextLastName,
          full_name: fullName,
          name: fullName,
        },
      });

      if (profileUpdate.error) {
        throw profileUpdate.error;
      }

      let emailChanged = false;

      if (nextEmail !== (user.email ?? "").toLowerCase()) {
        const emailUpdate = await supabase.auth.updateUser({
          email: nextEmail,
        });

        if (emailUpdate.error) {
          throw emailUpdate.error;
        }

        emailChanged = true;
      }

      if (nextPassword) {
        const passwordUpdate = await supabase.auth.updateUser({
          password: nextPassword,
        });

        if (passwordUpdate.error) {
          throw passwordUpdate.error;
        }
      }

      const refreshed = await supabase.auth.getUser();
      if (refreshed.data.user) {
        setUser(refreshed.data.user);
      } else if (profileUpdate.data.user) {
        setUser(profileUpdate.data.user);
      }

      setProfileNewPassword("");
      setProfileConfirmPassword("");

      setProfileMessage(
        emailChanged
          ? "Profile saved. Check your email to confirm the new email address if confirmation is required."
          : nextPassword
            ? "Profile and password updated."
            : "Profile updated.",
      );
    } catch (error) {
      setProfileError(
        error instanceof Error
          ? error.message
          : "Unable to update your profile.",
      );
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();

    localStorage.removeItem("coachboard_team_code");
    localStorage.removeItem("coachboard_coach_name");

    setTeamCode("");
    setTeamCodeInput("");
    setRoomCoaches([]);
    setUser(null);
    setOrganization(null);
    setOrganizationChecked(false);
    setOrganizationMode("choose");
    setOrganizationName("");
    setOrganizationInviteCode("");
    setOrganizationError("");
    setEmail("");
    setPassword("");
    setAuthMode("login");

    window.location.reload();
  }
  if (user && !organizationChecked) {
    return (
      <div
        className="coachboard-login-page"
        style={{
          minHeight: "100svh",
          display: "grid",
          placeItems: "center",
          background:
            "radial-gradient(circle at top, rgba(220,38,38,.18), transparent 38%), #050505",
          color: "white",
          padding: 24,
          fontFamily: "Arial",
        }}
      >
        <div
          style={{
            ...cardStyle,
            width: "min(520px, 100%)",
            padding: 28,
            textAlign: "center",
          }}
        >
          <div style={panelHeaderStyle}>COACHBOARD</div>
          <h1 style={{ margin: "10px 0 8px", fontSize: 32 }}>
            Loading Your Organization
          </h1>
          <p style={{ color: "#cbd5e1", margin: 0 }}>
            Checking your team membership...
          </p>
        </div>
      </div>
    );
  }

  if (user && organizationChecked && !organization) {
    return (
      <div
        className="coachboard-login-page"
        style={{
          minHeight: "100svh",
          display: "grid",
          placeItems: "center",
          background:
            "radial-gradient(circle at top, rgba(220,38,38,.20), transparent 40%), #050505",
          color: "white",
          padding: 24,
          fontFamily: "Arial",
        }}
      >
        <section
          style={{
            ...cardStyle,
            width: "min(640px, 100%)",
            padding: 28,
            display: "grid",
            gap: 18,
          }}
        >
          <div>
            <div style={panelHeaderStyle}>COACHBOARD ORGANIZATION</div>
            <h1
              style={{
                margin: "8px 0 6px",
                fontSize: 34,
                letterSpacing: "-.03em",
              }}
            >
              Connect Your Program
            </h1>
            <p style={{ color: "#cbd5e1", lineHeight: 1.6, margin: 0 }}>
              {organizationInviteCode
                ? "You were invited to join an existing CoachBoard organization."
                : "Create your organization if you are the first coach from your program, or enter the code provided by another coach."}
            </p>
          </div>

          {organizationError && (
            <div
              style={{
                padding: "12px 14px",
                borderRadius: 12,
                background: "rgba(127,29,29,.55)",
                border: "1px solid rgba(248,113,113,.55)",
                color: "#fecaca",
                fontWeight: 800,
              }}
            >
              {organizationError}
            </div>
          )}

          {organizationMode === "choose" && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 14,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setOrganizationMode("create");
                  setOrganizationError("");
                }}
                style={{
                  ...buttonBase,
                  minHeight: 130,
                  padding: 20,
                  textAlign: "left",
                  background:
                    "linear-gradient(180deg, #ef4444 0%, #991b1b 100%)",
                  color: "white",
                }}
              >
                <strong style={{ display: "block", fontSize: 21 }}>
                  Create Organization
                </strong>
                <span
                  style={{
                    display: "block",
                    marginTop: 8,
                    color: "#fee2e2",
                    lineHeight: 1.45,
                  }}
                >
                  Choose this if you are the first person from your program.
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOrganizationMode("join");
                  setOrganizationError("");
                }}
                style={{
                  ...buttonBase,
                  minHeight: 130,
                  padding: 20,
                  textAlign: "left",
                  background:
                    "linear-gradient(180deg, #1f2937 0%, #0f172a 100%)",
                  color: "white",
                }}
              >
                <strong style={{ display: "block", fontSize: 21 }}>
                  Join With Code
                </strong>
                <span
                  style={{
                    display: "block",
                    marginTop: 8,
                    color: "#cbd5e1",
                    lineHeight: 1.45,
                  }}
                >
                  Choose this when another coach has given you the organization
                  invite code.
                </span>
              </button>
            </div>
          )}

          {organizationMode === "create" && (
            <div style={{ display: "grid", gap: 12 }}>
              <label style={{ fontWeight: 900 }}>Organization or Team Name</label>
              <input
                value={organizationName}
                onChange={(event) =>
                  setOrganizationName(event.target.value)
                }
                placeholder="Enter organization or team name"
                style={{
                  padding: 14,
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,.18)",
                  fontSize: 16,
                  fontWeight: 800,
                  color: "#111827",
                  background: "#ffffff",
                  caretColor: "#111827",
                }}
              />

              <label style={{ fontWeight: 900 }}>Season</label>
              <input
                type="number"
                min="2000"
                max="2100"
                value={organizationSeason}
                onChange={(event) =>
                  setOrganizationSeason(event.target.value)
                }
                placeholder="Enter season (e.g. 2026)"
                style={{
                  padding: 14,
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,.18)",
                  fontSize: 16,
                  fontWeight: 800,
                  color: "#111827",
                  background: "#ffffff",
                  caretColor: "#111827",
                }}
              />

              <div style={{ display: "grid", gap: 8 }}>
                <label style={{ fontWeight: 900 }}>Football Type</label>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(105px, 1fr))",
                    gap: 8,
                  }}
                >
                  {(
                    [
                      ["11man", "11-Man"],
                      ["9man", "9-Man"],
                      ["8man", "8-Man"],
                      ["6man", "6-Man"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setFootballTeamSize(value)}
                      style={{
                        ...buttonBase,
                        padding: "10px 8px",
                        background:
                          footballTeamSize === value
                            ? "linear-gradient(180deg, #ef4444 0%, #991b1b 100%)"
                            : "#111827",
                        color: "white",
                        border:
                          footballTeamSize === value
                            ? "1px solid rgba(248,113,113,.9)"
                            : "1px solid rgba(255,255,255,.12)",
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: "grid", gap: 8 }}>
                <label style={{ fontWeight: 900 }}>Field Type</label>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(125px, 1fr))",
                    gap: 8,
                  }}
                >
                  {(
                    [
                      ["highschool", "High School"],
                      ["college", "College"],
                      ["nfl", "NFL"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setFieldTemplate(value)}
                      style={{
                        ...buttonBase,
                        padding: "10px 8px",
                        background:
                          fieldTemplate === value
                            ? "linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%)"
                            : "#111827",
                        color: "white",
                        border:
                          fieldTemplate === value
                            ? "1px solid rgba(96,165,250,.9)"
                            : "1px solid rgba(255,255,255,.12)",
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={createOrganization}
                disabled={organizationSaving}
                style={{
                  ...buttonBase,
                  marginTop: 4,
                  background:
                    "linear-gradient(180deg, #ef4444 0%, #991b1b 100%)",
                  color: "white",
                }}
              >
                {organizationSaving
                  ? "CREATING ORGANIZATION..."
                  : "CREATE ORGANIZATION"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setOrganizationMode("choose");
                  setOrganizationError("");
                }}
                style={{
                  ...buttonBase,
                  background: "#111827",
                  color: "white",
                }}
              >
                Back
              </button>
            </div>
          )}

          {organizationMode === "join" && (
            <div style={{ display: "grid", gap: 12 }}>
              <label style={{ fontWeight: 900 }}>
                Organization Invite Code
              </label>
              <input
                value={organizationInviteCode}
                onChange={(event) =>
                  setOrganizationInviteCode(
                    event.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, "")
                      .slice(0, 12),
                  )
                }
                placeholder="Enter code"
                style={{
                  padding: 14,
                  borderRadius: 12,
                  border: "1px solid rgba(255,255,255,.18)",
                  fontSize: 20,
                  fontWeight: 950,
                  letterSpacing: ".12em",
                  textTransform: "uppercase",
                  color: "#111827",
                  background: "#ffffff",
                  caretColor: "#111827",
                }}
              />

              <button
                type="button"
                onClick={joinOrganization}
                disabled={organizationSaving}
                style={{
                  ...buttonBase,
                  marginTop: 4,
                  background:
                    "linear-gradient(180deg, #22c55e 0%, #15803d 100%)",
                  color: "white",
                }}
              >
                {organizationSaving
                  ? "JOINING ORGANIZATION..."
                  : "JOIN ORGANIZATION"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setOrganizationMode("choose");
                  setOrganizationError("");
                }}
                style={{
                  ...buttonBase,
                  background: "#111827",
                  color: "white",
                }}
              >
                Back
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            style={{
              border: "none",
              background: "transparent",
              color: "#94a3b8",
              cursor: "pointer",
              fontWeight: 800,
            }}
          >
            Sign out and use a different account
          </button>
        </section>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        className="coachboard-login-page"
        style={{
          position: "relative",
          minHeight: "100svh",
          overflowX: "hidden",
          backgroundColor: "#050505",
        }}
      >
        <style>{`
          .coachboard-login-page,
          .coachboard-login-page * {
            box-sizing: border-box;
          }

          @media (max-width: 1180px) {
            .coachboard-login-page {
              min-height: 100dvh !important;
              overflow-x: hidden !important;
            }

            .coachboard-login-bg {
              height: 100dvh !important;
              min-height: 100dvh !important;
              background-position: center center !important;
            }

            .coachboard-login-shell {
              width: 100% !important;
              min-height: 100dvh !important;
              display: grid !important;
              grid-template-columns: minmax(0, 1fr) !important;
              align-content: center !important;
              justify-items: center !important;
              gap: 14px !important;
              padding:
                max(18px, env(safe-area-inset-top))
                max(18px, env(safe-area-inset-right))
                max(18px, env(safe-area-inset-bottom))
                max(18px, env(safe-area-inset-left)) !important;
            }

            .coachboard-brand-side {
              width: min(560px, 100%) !important;
              min-width: 0 !important;
              padding: 0 !important;
              margin: 0 !important;
              display: flex !important;
              flex-direction: column !important;
              align-items: center !important;
              text-align: center !important;
            }

            .coachboard-logo {
              width: min(210px, 46vw) !important;
              max-height: 150px !important;
              object-fit: contain !important;
              margin: 0 auto 4px !important;
            }

            .coachboard-brand-side h1,
            .coachboard-features {
              display: none !important;
            }

            .coachboard-login-card {
              width: min(560px, 100%) !important;
              max-width: 560px !important;
              min-width: 0 !important;
              margin: 0 auto !important;
              padding: 22px !important;
              border-radius: 20px !important;
            }

            .coachboard-login-card h2 {
              font-size: clamp(28px, 4vw, 38px) !important;
              margin-top: 0 !important;
              margin-bottom: 7px !important;
              text-align: center !important;
            }

            .coachboard-login-card .coachboard-subtitle {
              text-align: center !important;
              margin-bottom: 14px !important;
            }

            .coachboard-login-card input {
              width: 100% !important;
              min-width: 0 !important;
              min-height: 48px !important;
              font-size: 16px !important;
            }

            .coachboard-login-button,
            .coachboard-create-button {
              width: 100% !important;
              min-height: 48px !important;
            }
          }

          @media (max-width: 700px) {
            .coachboard-login-shell {
              align-content: start !important;
              padding-top: 18px !important;
            }

            .coachboard-logo {
              width: min(170px, 52vw) !important;
              max-height: 112px !important;
            }

            .coachboard-login-card {
              padding: 18px !important;
              border-radius: 16px !important;
            }
          }

          @media (max-height: 760px) and (max-width: 1180px) {
            .coachboard-login-shell {
              align-content: start !important;
              padding-top: 12px !important;
              padding-bottom: 12px !important;
            }

            .coachboard-logo {
              width: 130px !important;
              max-height: 82px !important;
              margin-bottom: 0 !important;
            }

            .coachboard-login-card {
              padding: 15px 18px !important;
            }

            .coachboard-login-card h2 {
              font-size: 28px !important;
              margin-bottom: 3px !important;
            }

            .coachboard-login-card .coachboard-divider {
              margin-top: 8px !important;
              margin-bottom: 8px !important;
            }

            .coachboard-login-card label {
              margin-top: 7px !important;
            }

            .coachboard-login-card input {
              min-height: 43px !important;
            }

            .coachboard-login-card .coachboard-footer {
              margin-bottom: 0 !important;
            }
          }
        `}</style>

        <div
          className="coachboard-login-bg"
          style={{
            position: "fixed",
            inset: 0,
            width: "100%",
            height: "100svh",
            minHeight: "100svh",
            backgroundSize: "cover",
            backgroundPosition: "center",
            backgroundRepeat: "no-repeat",
            zIndex: 0,
            pointerEvents: "none",
          }}
        />

        <div
          className="coachboard-login-shell"
          style={{
            position: "relative",
            zIndex: 1,
            minHeight: "100svh",
          }}
        >
          <section className="coachboard-brand-side">
            <img
              src="/coachboard-logo.png"
              alt="CoachBoard"
              className="coachboard-logo"
            />

            <h1>
              The Ultimate Coaching
              <br />
              <span>Whiteboard</span> Platform
              <br />
              for Winners.
            </h1>

            <div className="coachboard-features">
              <div className="coachboard-feature">
                <div className="feature-icon">
                  <img src="/clipboard.svg" alt="Draw" width="28" height="28" />
                </div>
                <div>
                  <h3>Draw it.</h3>
                  <p>Create plays and strategies with our easy-to-use tools.</p>
                </div>
              </div>

              <div className="coachboard-feature">
                <div className="feature-icon">
                  <img src="/share.svg" alt="Share" width="28" height="28" />
                </div>
                <div>
                  <h3>Share it.</h3>
                  <p>Share your boards instantly with your team.</p>
                </div>
              </div>

              <div className="coachboard-feature">
                <div className="feature-icon">
                  <img src="/trophy.svg" alt="Win" width="28" height="28" />
                </div>
                <div>
                  <h3>Win it.</h3>
                  <p>Execute your game plan and achieve victory.</p>
                </div>
              </div>
            </div>
          </section>

          <section className="coachboard-login-card">
            <h2>
              {authMode === "login" ? "Welcome" : "Create"}{" "}
              <span>{authMode === "login" ? "Back" : "Account"}</span>
            </h2>

            <p className="coachboard-subtitle">
              {authMode === "login"
                ? "Log in to your CoachBoard account"
                : "Enter your name so coaches know who is in the Gameday Room"}
            </p>

            <div className="coachboard-divider">
              <div />
              <span>★</span>
              <div />
            </div>

            {authMode === "signup" && (
              <>
                <label>First Name</label>
                <input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Enter your first name"
                />

                <label>Last Name</label>
                <input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Enter your last name"
                />
              </>
            )}

            <label>Email</label>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
            />

            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
            />

            <div className="coachboard-login-options">
              <button
                type="button"
                onClick={async () => {
                  if (!email) {
                    alert("Enter your email first.");
                    return;
                  }

                  const { error } = await supabase.auth.resetPasswordForEmail(
                    email,
                    {
                      redirectTo: "https://coach-board-online1.vercel.app",
                    },
                  );

                  if (error) {
                    alert(error.message);
                    return;
                  }

                  alert("Password reset email sent.");
                }}
                style={{
                  background: "none",
                  border: "none",
                  color: "#ef4444",
                  cursor: "pointer",
                  fontWeight: 700,
                  padding: 0,
                }}
              >
                Forgot password?
              </button>
            </div>

            <button
              className="coachboard-login-button"
              onClick={async () => {
                if (authMode === "signup") {
                  const cleanedFirstName = firstName.trim();
                  const cleanedLastName = lastName.trim();
                  const fullName =
                    `${cleanedFirstName} ${cleanedLastName}`.trim();

                  if (!cleanedFirstName || !cleanedLastName) {
                    alert("Enter your first and last name.");
                    return;
                  }

                  const { error } = await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                      emailRedirectTo: "https://coach-board-online1.vercel.app",
                      data: {
                        first_name: cleanedFirstName,
                        last_name: cleanedLastName,
                        full_name: fullName,
                        name: fullName,
                      },
                    },
                  });

                  if (error) {
                    alert(error.message);
                    return;
                  }

                  alert(
                    "Check your email to confirm your account. Your name will be used in Gameday Rooms after you sign in.",
                  );
                } else {
                  const { data, error } =
                    await supabase.auth.signInWithPassword({
                      email,
                      password,
                    });

                  if (error) {
                    alert(error.message);
                    return;
                  }

                  setUser(data.user);
                }
              }}
            >
              {authMode === "login" ? "Log In →" : "Create Account →"}
            </button>

            <div className="coachboard-or">
              <div />
              <span>or</span>
              <div />
            </div>

            <button
              className="coachboard-create-button"
              onClick={() =>
                setAuthMode(authMode === "login" ? "signup" : "login")
              }
            >
              {authMode === "login"
                ? "Create your CoachBoard account"
                : "Already have an account? Login"}
            </button>

            <p className="coachboard-footer">
              Built for coaches. Designed for <span>champions.</span>
            </p>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div
      className="coachboard-app-background"
      style={{
        color: "white",
        padding: 18,
        fontFamily: "Arial",
      }}
      onPointerMove={(e) => {
        updatePlayerLongPress(e.clientX, e.clientY);
        updateDraggedPlayer(e.clientX, e.clientY);
        updateDrawing(e.clientX, e.clientY);
        updateLineEdit(e.clientX, e.clientY);
        updateZoneDraft(e.clientX, e.clientY);
        updateZoneDrag(e.clientX, e.clientY);
      }}
      onPointerUp={() => {
        finishPlayerLongPress();
        finalizeDrawing();
        finalizeLineEdit();
        finalizeZoneDraft();
        finalizeZoneDrag();
        setDraggingId(null);
        setDraggingSide(null);
        setActiveLineId(null);
      }}
      onPointerCancel={() => {
        finishPlayerLongPress();
        finalizeDrawing();
        finalizeLineEdit();
        finalizeZoneDraft();
        finalizeZoneDrag();
        setDraggingId(null);
        setDraggingSide(null);
        setActiveLineId(null);
      }}
    >
      <style>{`
        .coachboard-main-grid,
        .coachboard-center-column,
        .coachboard-player-column,
        .coachboard-tool-rail {
          min-width: 0;
        }

        @media (max-width: 1180px) {
          body.coachboard-field-fullscreen-active .coachboard-tool-rail,
          body.coachboard-field-fullscreen-active .coachboard-player-column {
            display: none !important;
          }

          body.coachboard-field-fullscreen-active .coachboard-main-grid {
            display: block !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
          }

          body.coachboard-field-fullscreen-active .coachboard-center-column {
            display: block !important;
            width: 100% !important;
            max-width: none !important;
          }

          .coachboard-field-fullscreen-shell {
            position: fixed !important;
            inset: 0 !important;
            width: 100dvw !important;
            height: 100dvh !important;
            min-height: 100dvh !important;
            max-width: none !important;
            max-height: none !important;
            margin: 0 !important;
            padding: 0 !important;
            border: 0 !important;
            border-radius: 0 !important;
            overflow: hidden !important;
            background: #000 !important;
            z-index: 2147483000 !important;
          }

          .coachboard-fullscreen-field-surface {
            width: 100% !important;
            height: 100% !important;
            min-height: 100% !important;
            max-height: none !important;
            margin: 0 !important;
            border-radius: 0 !important;
          }

          /* iPad/Safari can place its own fullscreen close control at top-left.
             Keep CoachBoard's menu away from that control. */
          .fullscreen-menu-toggle {
            left: auto !important;
            right: max(18px, env(safe-area-inset-right)) !important;
            top: max(18px, env(safe-area-inset-top)) !important;
            min-width: 52px !important;
            min-height: 48px !important;
          }

          .fullscreen-quick-toolbar {
            /* Leave a protected zone for iPad/Safari's native fullscreen X
               so the first CoachBoard tool is always fully visible. */
            left: max(96px, calc(env(safe-area-inset-left) + 82px)) !important;
            right: max(86px, calc(env(safe-area-inset-right) + 68px)) !important;
            top: max(18px, env(safe-area-inset-top)) !important;
            padding-left: 10px !important;
            scroll-padding-left: 10px !important;
          }

          .coachboard-app-background {
            padding: 8px !important;
            overflow-x: hidden !important;
          }

          /* Tablet Coach Tools becomes a compact command dock instead of a
             stretched desktop sidebar. */
          .coachboard-tool-rail {
            display: grid !important;
            grid-template-columns:
              minmax(118px, 0.8fr)
              minmax(220px, 1.45fr)
              repeat(4, minmax(100px, 1fr)) !important;
            align-items: stretch !important;
            gap: 7px !important;
            width: 100% !important;
            padding: 8px !important;
            border-radius: 16px !important;
            background:
              linear-gradient(
                135deg,
                rgba(15, 23, 42, .96),
                rgba(2, 6, 23, .93)
              ) !important;
            border: 1px solid rgba(148, 163, 184, .18) !important;
            box-shadow:
              0 16px 36px rgba(0,0,0,.28),
              inset 0 1px 0 rgba(255,255,255,.035) !important;
            overflow: visible !important;
          }

          .coach-tools-title {
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            min-width: 0 !important;
            padding: 0 9px !important;
            margin: 0 !important;
            border-radius: 11px !important;
            color: #f87171 !important;
            background: rgba(239,68,68,.07) !important;
            border: 1px solid rgba(248,113,113,.13) !important;
            text-align: center !important;
            font-size: 11px !important;
            letter-spacing: .12em !important;
            line-height: 1.15 !important;
          }

          .coach-tools-view-group {
            display: grid !important;
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
            gap: 6px !important;
            padding: 5px !important;
            border-radius: 12px !important;
            background: rgba(255,255,255,.035) !important;
            border: 1px solid rgba(255,255,255,.07) !important;
            min-width: 0 !important;
          }

          .coach-tools-view-label {
            display: none !important;
          }

          .coach-tool-view-button,
          .coach-tool-nav-button,
          .coach-tool-gameday-button {
            width: 100% !important;
            min-width: 0 !important;
            min-height: 48px !important;
            margin: 0 !important;
            padding: 8px 10px !important;
            border-radius: 11px !important;
            font-size: 12px !important;
            font-weight: 900 !important;
            line-height: 1.08 !important;
            text-align: center !important;
            white-space: normal !important;
            box-shadow: none !important;
          }

          .coach-tool-nav-button {
            background:
              linear-gradient(
                180deg,
                rgba(30,41,59,.94),
                rgba(10,15,25,.97)
              ) !important;
            border: 1px solid rgba(148,163,184,.14) !important;
          }

          .coach-tool-nav-button:hover {
            border-color: rgba(248,113,113,.35) !important;
          }

          .coach-profile-button {
            position: relative !important;
          }

          .coach-profile-button::before {
            content: "●";
            margin-right: 6px;
            color: #f87171;
            font-size: 9px;
            vertical-align: middle;
          }

          .coach-tools-gameday-wrap {
            margin: 0 !important;
            min-width: 0 !important;
          }

          .coach-tool-gameday-button {
            height: 100% !important;
            min-height: 48px !important;
          }

          .coach-tools-gameday-wrap > div {
            display: none !important;
          }

          .coach-tools-organization-card {
            grid-column: span 2 !important;
            width: 100% !important;
            min-width: 0 !important;
            min-height: 48px !important;
            margin: 0 !important;
            padding: 8px 11px !important;
            border-radius: 11px !important;
          }

          .coach-tools-organization-card > div:nth-child(3),
          .coach-tools-organization-card > button {
            display: none !important;
          }

          .coachboard-main-grid {
            grid-template-columns: minmax(0, 1fr) !important;
            gap: 9px !important;
            width: 100% !important;
            max-width: none !important;
          }

          .coachboard-tool-rail {
            grid-column: 1 !important;
            grid-row: auto !important;
            position: sticky !important;
            top: 0 !important;
            z-index: 4500 !important;
            min-width: 0 !important;
          }

          .coachboard-center-column {
            grid-column: 1 !important;
            grid-row: auto !important;
            width: 100% !important;
            max-width: none !important;
            gap: 9px !important;
          }

          .coachboard-center-column > * {
            min-width: 0 !important;
            max-width: 100% !important;
          }

          .coachboard-player-column {
            grid-column: 1 !important;
            grid-row: auto !important;
            width: 100% !important;
            max-width: none !important;
            padding: 11px !important;
            gap: 9px !important;
          }

          .coachboard-player-column input,
          .coachboard-player-column select,
          .coachboard-player-column button {
            min-height: 44px;
          }
        }

        @media (max-width: 820px) {
          .coachboard-app-background {
            padding: 6px !important;
          }

          .coachboard-tool-rail {
            grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
          }

          .coach-tools-title {
            grid-column: span 1 !important;
          }

          .coach-tools-view-group {
            grid-column: span 2 !important;
          }

          .coach-tool-view-button,
          .coach-tool-nav-button,
          .coach-tool-gameday-button {
            min-height: 46px !important;
            font-size: 11px !important;
          }

          .coach-tools-organization-card {
            grid-column: span 2 !important;
          }

          .coachboard-main-grid {
            gap: 7px !important;
          }



          .coachboard-player-column {
            padding: 9px !important;
          }

          .coach-profile-modal {
            padding: 16px !important;
            max-height: calc(100dvh - 20px) !important;
          }

          .coachboard-organization-members-row {
            grid-template-columns: minmax(0, 1fr) !important;
          }

          .coach-profile-modal > div:nth-of-type(2),
          .coach-profile-modal > div:nth-of-type(4) {
            grid-template-columns: minmax(0, 1fr) !important;
          }

          .coachboard-center-column input,
          .coachboard-center-column select,
          .coachboard-center-column button,
          .coachboard-player-column input,
          .coachboard-player-column select,
          .coachboard-player-column button {
            min-height: 44px;
          }
        }
      `}</style>

      {showCoachProfile && user && (
        <div
          onClick={closeCoachProfile}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 12000,
            display: "grid",
            placeItems: "center",
            padding: 18,
            background: "rgba(0,0,0,.78)",
            backdropFilter: "blur(9px)",
          }}
        >
          <section
            className="coach-profile-modal"
            onClick={(event) => event.stopPropagation()}
            style={{
              ...cardStyle,
              width: "min(620px, 100%)",
              maxHeight: "min(760px, calc(100dvh - 36px))",
              overflowY: "auto",
              padding: 22,
              display: "grid",
              gap: 16,
              border: "1px solid rgba(248,113,113,.28)",
              boxShadow: "0 28px 80px rgba(0,0,0,.58)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 14,
                alignItems: "flex-start",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  minWidth: 0,
                }}
              >
                <div
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                    background:
                      "linear-gradient(180deg, #ef4444 0%, #991b1b 100%)",
                    color: "white",
                    fontWeight: 950,
                    fontSize: 20,
                    border: "2px solid rgba(248,113,113,.55)",
                    flex: "0 0 auto",
                  }}
                >
                  {(
                    `${profileFirstName?.[0] ?? ""}${
                      profileLastName?.[0] ?? ""
                    }`.trim() || "C"
                  ).toUpperCase()}
                </div>

                <div style={{ minWidth: 0 }}>
                  <div style={panelHeaderStyle}>COACH PROFILE</div>
                  <h2
                    style={{
                      margin: "4px 0 2px",
                      color: "white",
                      fontSize: 25,
                      lineHeight: 1.05,
                    }}
                  >
                    {getProfileFullName(user)}
                  </h2>
                  <div
                    style={{
                      color: "#94a3b8",
                      fontSize: 13,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {organization
                      ? `${organization.team_name} • ${organization.role}`
                      : "CoachBoard Account"}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={closeCoachProfile}
                disabled={profileSaving}
                style={{
                  ...buttonBase,
                  width: 42,
                  minWidth: 42,
                  height: 42,
                  padding: 0,
                  borderRadius: 12,
                  background: "#111827",
                  color: "white",
                  fontSize: 20,
                }}
                aria-label="Close profile"
              >
                ×
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 10,
              }}
            >
              <label style={{ display: "grid", gap: 6 }}>
                <span
                  style={{
                    color: "#cbd5e1",
                    fontSize: 11,
                    fontWeight: 900,
                    letterSpacing: ".08em",
                  }}
                >
                  FIRST NAME
                </span>
                <input
                  value={profileFirstName}
                  onChange={(event) =>
                    setProfileFirstName(event.target.value)
                  }
                  style={{
                    ...inputStyle,
                    width: "100%",
                    minWidth: 0,
                  }}
                  placeholder="First name"
                />
              </label>

              <label style={{ display: "grid", gap: 6 }}>
                <span
                  style={{
                    color: "#cbd5e1",
                    fontSize: 11,
                    fontWeight: 900,
                    letterSpacing: ".08em",
                  }}
                >
                  LAST NAME
                </span>
                <input
                  value={profileLastName}
                  onChange={(event) =>
                    setProfileLastName(event.target.value)
                  }
                  style={{
                    ...inputStyle,
                    width: "100%",
                    minWidth: 0,
                  }}
                  placeholder="Last name"
                />
              </label>
            </div>

            <label style={{ display: "grid", gap: 6 }}>
              <span
                style={{
                  color: "#cbd5e1",
                  fontSize: 11,
                  fontWeight: 900,
                  letterSpacing: ".08em",
                }}
              >
                EMAIL
              </span>
              <input
                type="email"
                value={profileEmail}
                onChange={(event) => setProfileEmail(event.target.value)}
                style={{
                  ...inputStyle,
                  width: "100%",
                  minWidth: 0,
                }}
                placeholder="coach@example.com"
              />
              <span style={{ color: "#64748b", fontSize: 11 }}>
                Changing your email may require confirmation from the new
                address before the change becomes active.
              </span>
            </label>

            <details
              style={{
                padding: 12,
                borderRadius: 12,
                background: "rgba(255,255,255,.04)",
                border: "1px solid rgba(255,255,255,.10)",
              }}
            >
              <summary style={{ color: "white", fontWeight: 900, cursor: "pointer", padding: "4px 0" }}>
                Data Management
              </summary>
              <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                <div style={{ color: "#94a3b8", fontSize: 12, lineHeight: 1.5 }}>
                  Saved CoachBoard data is automatically retained in this browser.
                  Download a backup for safekeeping or restore an existing backup.
                  Restoring replaces matching local data; download a current backup first.
                </div>
                <button
                  type="button"
                  style={{ ...buttonBase, background: "#166534", color: "white", padding: "10px 12px", width: "100%" }}
                  onClick={downloadCoachBoardBackup}
                >
                  Download Data Backup
                </button>
                <button
                  type="button"
                  style={{ ...buttonBase, background: "#334155", color: "white", padding: "10px 12px", width: "100%" }}
                  onClick={() => document.getElementById("coachboard-profile-backup-file")?.click()}
                >
                  Restore Data Backup
                </button>
                <input
                  id="coachboard-profile-backup-file"
                  type="file"
                  accept=".json,application/json"
                  style={{ display: "none" }}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void restoreCoachBoardBackup(file);
                    event.target.value = "";
                  }}
                />
              </div>
            </details>

            <div
              style={{
                paddingTop: 4,
                borderTop: "1px solid rgba(255,255,255,.08)",
              }}
            >
              <div style={panelHeaderStyle}>PASSWORD</div>
              <div style={{ color: "#94a3b8", fontSize: 12, marginTop: 4 }}>
                Leave these blank if you do not want to change your password.
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 10,
              }}
            >
              <label style={{ display: "grid", gap: 6 }}>
                <span
                  style={{
                    color: "#cbd5e1",
                    fontSize: 11,
                    fontWeight: 900,
                    letterSpacing: ".08em",
                  }}
                >
                  NEW PASSWORD
                </span>
                <input
                  type="password"
                  value={profileNewPassword}
                  onChange={(event) =>
                    setProfileNewPassword(event.target.value)
                  }
                  style={{
                    ...inputStyle,
                    width: "100%",
                    minWidth: 0,
                  }}
                  placeholder="New password"
                  autoComplete="new-password"
                />
              </label>

              <label style={{ display: "grid", gap: 6 }}>
                <span
                  style={{
                    color: "#cbd5e1",
                    fontSize: 11,
                    fontWeight: 900,
                    letterSpacing: ".08em",
                  }}
                >
                  CONFIRM PASSWORD
                </span>
                <input
                  type="password"
                  value={profileConfirmPassword}
                  onChange={(event) =>
                    setProfileConfirmPassword(event.target.value)
                  }
                  style={{
                    ...inputStyle,
                    width: "100%",
                    minWidth: 0,
                  }}
                  placeholder="Confirm password"
                  autoComplete="new-password"
                />
              </label>
            </div>

            {organization && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: "rgba(255,255,255,.04)",
                  border: "1px solid rgba(255,255,255,.08)",
                  display: "grid",
                  gap: 5,
                }}
              >
                <div style={panelHeaderStyle}>ORGANIZATION</div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <strong style={{ color: "white" }}>
                    {organization.team_name}
                  </strong>
                  <span style={{ color: "#94a3b8", textTransform: "capitalize" }}>
                    {organization.role}
                  </span>
                </div>
              </div>
            )}

            {profileError && (
              <div
                style={{
                  padding: 11,
                  borderRadius: 11,
                  background: "rgba(127,29,29,.35)",
                  border: "1px solid rgba(248,113,113,.35)",
                  color: "#fecaca",
                  fontWeight: 800,
                  fontSize: 13,
                }}
              >
                {profileError}
              </div>
            )}

            {profileMessage && (
              <div
                style={{
                  padding: 11,
                  borderRadius: 11,
                  background: "rgba(22,101,52,.32)",
                  border: "1px solid rgba(74,222,128,.28)",
                  color: "#bbf7d0",
                  fontWeight: 800,
                  fontSize: 13,
                }}
              >
                {profileMessage}
              </div>
            )}

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr auto",
                gap: 9,
                alignItems: "center",
              }}
            >
              <button
                type="button"
                onClick={saveCoachProfile}
                disabled={profileSaving}
                style={{
                  ...buttonBase,
                  minHeight: 48,
                  background: "#dc2626",
                  color: "white",
                  fontWeight: 950,
                  opacity: profileSaving ? 0.65 : 1,
                }}
              >
                {profileSaving ? "Saving..." : "Save Profile"}
              </button>

              <button
                type="button"
                onClick={handleLogout}
                disabled={profileSaving}
                style={{
                  ...buttonBase,
                  minHeight: 48,
                  background: "#111827",
                  color: "#fca5a5",
                  border: "1px solid rgba(248,113,113,.24)",
                }}
              >
                Log Out
              </button>
            </div>
          </section>
        </div>
      )}

      {showOrganizationPanel && organization && (
        <div
          onClick={() => setShowOrganizationPanel(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            display: "grid",
            placeItems: "center",
            padding: 20,
            background: "rgba(0,0,0,.78)",
            backdropFilter: "blur(8px)",
          }}
        >
          <section
            onClick={(event) => event.stopPropagation()}
            style={{
              ...cardStyle,
              width: "min(860px, 100%)",
              maxHeight: "min(860px, calc(100dvh - 36px))",
              overflowY: "auto",
              padding: 28,
              color: "white",
            }}
          >
            <div style={panelHeaderStyle}>COACHBOARD ORGANIZATION</div>
            <h2
              style={{
                margin: "8px 0 4px",
                fontSize: 30,
                letterSpacing: "-.03em",
              }}
            >
              {organization.team_name}
            </h2>
            <div style={{ color: "#94a3b8", fontWeight: 800 }}>
              {organization.season} Season • {organization.role}
            </div>

            {organization.invite_code ? (
              <div
                style={{
                  marginTop: 22,
                  padding: 20,
                  borderRadius: 16,
                  background: "rgba(220,38,38,.15)",
                  border: "1px solid rgba(248,113,113,.35)",
                }}
              >
                <div
                  style={{
                    color: "#fca5a5",
                    fontSize: 11,
                    fontWeight: 950,
                    letterSpacing: ".14em",
                    textTransform: "uppercase",
                  }}
                >
                  Organization Invite Code
                </div>

                <div
                  style={{
                    marginTop: 9,
                    fontSize: 34,
                    fontWeight: 950,
                    letterSpacing: ".16em",
                    color: "#ffffff",
                    overflowWrap: "anywhere",
                  }}
                >
                  {organization.invite_code}
                </div>

                <p
                  style={{
                    margin: "12px 0 0",
                    color: "#cbd5e1",
                    lineHeight: 1.5,
                  }}
                >
                  Share this code with coaches who should join your program.
                  They will enter it after signing in.
                </p>

                <button
                  type="button"
                  onClick={copyOrganizationInviteCode}
                  style={{
                    ...buttonBase,
                    width: "100%",
                    marginTop: 16,
                    background:
                      "linear-gradient(180deg, #22c55e 0%, #15803d 100%)",
                    color: "white",
                  }}
                >
                  {organizationCodeCopied ? "CODE COPIED" : "COPY CODE"}
                </button>

                <button
                  type="button"
                  onClick={copyOrganizationInviteLink}
                  style={{
                    ...buttonBase,
                    width: "100%",
                    marginTop: 10,
                    background:
                      "linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%)",
                    color: "white",
                  }}
                >
                  {organizationLinkCopied
                    ? "INVITE LINK COPIED"
                    : "COPY INVITE LINK"}
                </button>
              </div>
            ) : (
              <div
                style={{
                  marginTop: 22,
                  padding: 16,
                  borderRadius: 14,
                  background: "rgba(127,29,29,.45)",
                  border: "1px solid rgba(248,113,113,.45)",
                  color: "#fecaca",
                  fontWeight: 800,
                }}
              >
                No invite code is assigned to this organization yet.
              </div>
            )}

            <div
              style={{
                marginTop: 18,
                paddingTop: 18,
                borderTop: "1px solid rgba(255,255,255,.09)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <div style={panelHeaderStyle}>ORGANIZATION MEMBERS</div>
                  <h3
                    style={{
                      margin: "5px 0 0",
                      color: "white",
                      fontSize: 21,
                    }}
                  >
                    {organizationMembers.length} Member
                    {organizationMembers.length === 1 ? "" : "s"}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => void refreshOrganizationMembers()}
                  disabled={organizationMembersLoading}
                  style={{
                    ...buttonBase,
                    padding: "9px 12px",
                    minHeight: 40,
                    background: "#111827",
                    color: "white",
                  }}
                >
                  {organizationMembersLoading ? "Loading..." : "Refresh"}
                </button>
              </div>

              <div
                style={{
                  marginTop: 8,
                  color: "#94a3b8",
                  fontSize: 12,
                  lineHeight: 1.45,
                }}
              >
                Owner has full organization control. Co-Owners can manage
                coaches and viewers. Only the Owner can transfer ownership.
              </div>

              {organizationMembersError && (
                <div
                  style={{
                    marginTop: 12,
                    padding: 10,
                    borderRadius: 10,
                    background: "rgba(127,29,29,.38)",
                    border: "1px solid rgba(248,113,113,.34)",
                    color: "#fecaca",
                    fontWeight: 800,
                    fontSize: 12,
                  }}
                >
                  {organizationMembersError}
                </div>
              )}

              {organizationMembersMessage && (
                <div
                  style={{
                    marginTop: 12,
                    padding: 10,
                    borderRadius: 10,
                    background: "rgba(22,101,52,.30)",
                    border: "1px solid rgba(74,222,128,.28)",
                    color: "#bbf7d0",
                    fontWeight: 800,
                    fontSize: 12,
                  }}
                >
                  {organizationMembersMessage}
                </div>
              )}

              <div
                style={{
                  display: "grid",
                  gap: 8,
                  marginTop: 12,
                }}
              >
                {organizationMembersLoading &&
                  organizationMembers.length === 0 && (
                    <div
                      style={{
                        padding: 16,
                        borderRadius: 12,
                        background: "rgba(255,255,255,.035)",
                        color: "#94a3b8",
                      }}
                    >
                      Loading organization members...
                    </div>
                  )}

                {!organizationMembersLoading &&
                  organizationMembers.length === 0 &&
                  !organizationMembersError && (
                    <div
                      style={{
                        padding: 16,
                        borderRadius: 12,
                        background: "rgba(255,255,255,.035)",
                        color: "#94a3b8",
                      }}
                    >
                      No organization members were returned.
                    </div>
                  )}

                {organizationMembers.map((member) => {
                  const isCurrentUser = member.user_id === user?.id;
                  const busy =
                    organizationMemberActionId === member.user_id;
                  const canManage = canManageOrganizationMembers();
                  const currentUserIsOwner = organization.role === "owner";

                  const canChangeThisMember =
                    canManage &&
                    !isCurrentUser &&
                    (currentUserIsOwner || member.role !== "owner");

                  const canRemoveThisMember =
                    canManage &&
                    !isCurrentUser &&
                    member.role !== "owner" &&
                    !(
                      organization.role === "admin" &&
                      member.role === "admin"
                    );

                  return (
                    <div
                      key={member.user_id}
                      className="coachboard-organization-members-row"
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "minmax(0, 1.5fr) minmax(135px, .7fr) auto",
                        gap: 10,
                        alignItems: "center",
                        padding: 12,
                        borderRadius: 13,
                        background:
                          member.role === "owner"
                            ? "rgba(220,38,38,.10)"
                            : "rgba(255,255,255,.035)",
                        border:
                          member.role === "owner"
                            ? "1px solid rgba(248,113,113,.28)"
                            : "1px solid rgba(255,255,255,.07)",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            color: "white",
                            fontWeight: 900,
                            fontSize: 14,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {organizationMemberDisplayName(member)}
                          {isCurrentUser ? " (You)" : ""}
                        </div>
                        <div
                          style={{
                            marginTop: 3,
                            color: "#94a3b8",
                            fontSize: 11,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {member.email}
                        </div>
                      </div>

                      {canChangeThisMember ? (
                        <select
                          value={member.role}
                          disabled={busy}
                          onChange={(event) =>
                            void changeOrganizationMemberRole(
                              member,
                              event.target.value as OrganizationRole,
                            )
                          }
                          style={{
                            ...inputStyle,
                            width: "100%",
                            minWidth: 0,
                            padding: "8px 9px",
                            minHeight: 40,
                          }}
                        >
                          <option value="owner" disabled={!currentUserIsOwner}>
                            Owner
                          </option>
                          <option value="admin">Co-Owner</option>
                          <option value="coach">Coach</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      ) : (
                        <div
                          style={{
                            padding: "9px 10px",
                            borderRadius: 9,
                            background:
                              member.role === "owner"
                                ? "rgba(220,38,38,.18)"
                                : "rgba(255,255,255,.06)",
                            color:
                              member.role === "owner"
                                ? "#fecaca"
                                : "#e2e8f0",
                            fontWeight: 900,
                            fontSize: 12,
                            textAlign: "center",
                          }}
                        >
                          {organizationRoleLabel(member.role)}
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={!canRemoveThisMember || busy}
                        onClick={() =>
                          void removeOrganizationMember(member)
                        }
                        style={{
                          ...buttonBase,
                          minHeight: 40,
                          padding: "8px 11px",
                          background: canRemoveThisMember
                            ? "#7f1d1d"
                            : "#111827",
                          color: canRemoveThisMember
                            ? "#fecaca"
                            : "#64748b",
                          opacity: busy ? 0.65 : 1,
                        }}
                      >
                        {busy ? "..." : "Remove"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowOrganizationPanel(false)}
              style={{
                ...buttonBase,
                width: "100%",
                marginTop: 16,
                background: "#111827",
                color: "white",
              }}
            >
              CLOSE
            </button>
          </section>
        </div>
      )}

      {showGamedayRoom && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,.72)",
            zIndex: 2147483646,
            display: "grid",
            placeItems: "center",
            padding: 20,
          }}
        >
          <div
            style={{
              ...cardStyle,
              width: "min(460px, 100%)",
              padding: 18,
              display: "grid",
              gap: 12,
            }}
          >
            <div style={panelHeaderStyle}>Gameday Room</div>

            <div style={{ color: "white", fontWeight: 900, fontSize: 22 }}>
              {teamCode ? `Room Code: ${teamCode}` : "Create or Join a Room"}
            </div>

            <div style={{ color: "#d1d5db", fontSize: 13, fontWeight: 800 }}>
              You will appear as {getCoachDisplayName(user)} based on the name
              saved to your account.
            </div>

            <input
              value={teamCodeInput}
              onChange={(e) => setTeamCodeInput(cleanTeamCode(e.target.value))}
              placeholder="Enter team code"
              style={{
                padding: 12,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,.15)",
                color: "black",
                fontWeight: 800,
                textTransform: "uppercase",
              }}
            />

            <button
              onClick={() => {
                if (!user) {
                  alert("Sign in before creating a Gameday Room.");
                  return;
                }

                const newCode = generateTeamCode();

                localStorage.setItem("coachboard_team_code", newCode);

                setTeamCode(newCode);
                setTeamCodeInput(newCode);
              }}
              style={{
                ...buttonBase,
                background: "#dc2626",
                color: "white",
              }}
            >
              Generate New Room Code
            </button>

            <button
              onClick={() => {
                const cleanedCode = cleanTeamCode(teamCodeInput);

                if (!user) {
                  alert("Sign in before joining a Gameday Room.");
                  return;
                }

                if (!cleanedCode) {
                  alert("Enter a team code.");
                  return;
                }

                localStorage.setItem("coachboard_team_code", cleanedCode);

                setTeamCode(cleanedCode);
                setTeamCodeInput(cleanedCode);
              }}
              style={{
                ...buttonBase,
                background: "#16a34a",
                color: "white",
              }}
            >
              Join Room
            </button>

            {teamCode && (
              <>
                <div style={{ color: "#facc15", fontWeight: 900 }}>
                  Share this code with your coaches: {teamCode}
                </div>

                <div style={{ color: "white", fontWeight: 900 }}>
                  Coaches currently in room:
                </div>

                <div style={{ display: "grid", gap: 6 }}>
                  {roomCoaches.length === 0 ? (
                    <div style={{ color: "#9ca3af" }}>No one listed yet.</div>
                  ) : (
                    roomCoaches.map((coach) => (
                      <div
                        key={coach.userId}
                        style={{
                          background: "#090b10",
                          borderRadius: 10,
                          padding: "8px 10px",
                          color: "white",
                          fontWeight: 800,
                        }}
                      >
                        {coach.name}
                      </div>
                    ))
                  )}
                </div>

                <button
                  onClick={() => {
                    localStorage.removeItem("coachboard_team_code");
                    localStorage.removeItem("coachboard_coach_name");
                    setTeamCode("");
                    setTeamCodeInput("");
                    setRoomCoaches([]);
                  }}
                  style={{
                    ...buttonBase,
                    background: "#374151",
                    color: "white",
                  }}
                >
                  Leave Room
                </button>
              </>
            )}

            <button
              onClick={() => setShowGamedayRoom(false)}
              style={{
                ...buttonBase,
                background: "#111827",
                color: "white",
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      <div
        className="coachboard-main-grid"
        style={{
          maxWidth: 1600,
          margin: "0 auto",
          display: "grid",
          gridTemplateColumns: "150px minmax(0,1fr) 380px",
          gap: 18,
        }}
      >
        <div
          className="coachboard-tool-rail"
          style={{
            ...cardStyle,
            padding: 14,
            display: "flex",
            flexDirection: "column",
            gap: 9,
          }}
        >
          <div className="coach-tools-title" style={panelHeaderStyle}>Coach Tools</div>
          <div
            className="coach-tools-view-group"
            style={{
              display: "grid",
              gap: 6,
              padding: "8px",
              background: "rgba(255,255,255,.045)",
              border: "1px solid rgba(255,255,255,.08)",
              borderRadius: 14,
            }}
          >
            <div
              className="coach-tools-view-label"
              style={{ ...panelHeaderStyle, color: "#d1d5db", fontSize: 10 }}
            >
              View
            </div>
            <button
              className="coach-tool-view-button"
              style={{
                ...buttonBase,
                width: "100%",
                background: coachFocus === "offense" ? "#dc2626" : "#090b10",
                color: "white",
                padding: "8px",
              }}
              onClick={() => applyCoachFocus("offense")}
            >
              Offense View
            </button>
            <button
              className="coach-tool-view-button"
              style={{
                ...buttonBase,
                width: "100%",
                background: coachFocus === "defense" ? "#dc2626" : "#090b10",
                color: "white",
                padding: "8px",
              }}
              onClick={() => applyCoachFocus("defense")}
            >
              Defense View
            </button>
            <button
              className="coach-tool-view-button"
              style={{
                ...buttonBase,
                width: "100%",
                background:
                  coachFocus === "specialTeams" ? "#dc2626" : "#090b10",
                color: "white",
                padding: "8px",
              }}
              onClick={() => applyCoachFocus("specialTeams")}
            >
              Special Teams
            </button>
            {coachFocus === "specialTeams" && (
              <select
                value={specialTeamsPreset}
                onChange={(event) =>
                  loadSpecialTeamsPreset(
                    event.target.value as SpecialTeamsPreset,
                  )
                }
                style={{
                  ...inputStyle,
                  width: "100%",
                  minHeight: 38,
                  gridColumn: "1 / -1",
                  fontWeight: 800,
                }}
              >
                {SPECIAL_TEAMS_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
              </select>
            )}
            {coachFocus === "specialTeams" &&
              footballTeamSize === "9man" &&
              specialTeamsUsesExpandedField && (
                <select
                  value={nineManFieldLength}
                  onChange={(event) => {
                    const next =
                      event.target.value as NineManFieldLength;
                    setNineManFieldLength(next);
                  }}
                  style={{
                    ...inputStyle,
                    width: "100%",
                    minHeight: 38,
                    gridColumn: "1 / -1",
                    fontWeight: 800,
                  }}
                >
                  <option value="80">9-Man Field: 80 Yards</option>
                  <option value="100">9-Man Field: 100 Yards</option>
                </select>
              )}
          </div>
          <button className="coach-tool-nav-button"
            style={{
              ...buttonBase,
              width: "100%",
              background:
                showCreateOffenseSet || showManageOffenseSets
                  ? "#dc2626"
                  : "#090b10",
              color: "white",
              padding: "8px",
            }}
            onClick={() => {
              const next = !(showCreateOffenseSet || showManageOffenseSets);
              setShowCreateOffenseSet(next);
              setShowManageOffenseSets(next);
              setShowCreatePlay(false);
              setShowManagePlays(false);
              setShowPlayLibrary(false);
              setShowCreateConcept(false);
              setShowManageConcepts(false);
              setShowPlaybooks(false);
              setShowGamePlan(false);
            }}
          >
            Formations
          </button>
          <button className="coach-tool-nav-button"
            style={{
              ...buttonBase,
              width: "100%",
              background:
                showCreatePlay || showManagePlays ? "#dc2626" : "#090b10",
              color: "white",
              padding: "8px",
            }}
            onClick={() => {
              const next = !(showCreatePlay || showManagePlays);
              setShowCreatePlay(next);
              setShowManagePlays(next);
              setShowPlayLibrary(next);
              setShowCreateOffenseSet(false);
              setShowManageOffenseSets(false);
              setShowCreateConcept(false);
              setShowManageConcepts(false);
              setShowPlaybooks(false);
              setShowGamePlan(false);
            }}
          >
            Plays
          </button>
          <button className="coach-tool-nav-button"
            style={{
              ...buttonBase,
              width: "100%",
              background:
                showCreateConcept || showManageConcepts ? "#dc2626" : "#090b10",
              color: "white",
              padding: "8px",
            }}
            onClick={() => {
              const next = !(showCreateConcept || showManageConcepts);
              setShowCreateConcept(next);
              setShowManageConcepts(next);
              setShowCreateOffenseSet(false);
              setShowManageOffenseSets(false);
              setShowCreatePlay(false);
              setShowManagePlays(false);
              setShowPlaybooks(false);
              setShowGamePlan(false);
            }}
          >
            Concepts
          </button>
          <button className="coach-tool-nav-button"
            style={{
              ...buttonBase,
              width: "100%",
              background: showPlaybooks ? "#dc2626" : "#090b10",
              color: "white",
              padding: "8px",
            }}
            onClick={() => {
              const next = !showPlaybooks;
              setShowPlaybooks(next);
              setShowCreateOffenseSet(false);
              setShowManageOffenseSets(false);
              setShowCreatePlay(false);
              setShowManagePlays(false);
              setShowPlayLibrary(false);
              setShowCreateConcept(false);
              setShowManageConcepts(false);
              setShowGamePlan(false);
            }}
          >
            Playbooks
          </button>
          <button className="coach-tool-nav-button"
            style={{
              ...buttonBase,
              width: "100%",
              background: showGamePlan ? "#dc2626" : "#090b10",
              color: "white",
              padding: "8px",
            }}
            onClick={() => {
              const next = !showGamePlan;
              setShowGamePlan(next);
              setShowCreateOffenseSet(false);
              setShowManageOffenseSets(false);
              setShowCreatePlay(false);
              setShowManagePlays(false);
              setShowPlayLibrary(false);
              setShowCreateConcept(false);
              setShowManageConcepts(false);
              setShowPlaybooks(false);
              setShowTeamSetup(false);
            }}
          >
            Game Plan
          </button>
          <button className="coach-tool-nav-button"
  style={{
    ...buttonBase,
    width: "100%",
    background: "#090b10",
    color: "white",
    padding: "8px",
  }}
  onClick={() => {
    window.location.href = "/analytics";
  }}
>
  Analytics
</button>
          <div className="coach-tools-gameday-wrap" style={{ marginTop: 14 }}>
            <button
              className="coach-tool-gameday-button"
              onClick={() => setShowGamedayRoom(true)}
              style={{
                width: "100%",
                padding: 10,
                borderRadius: 10,
                fontWeight: 900,
                background: teamCode ? "#16a34a" : "#dc2626",
                color: "white",
                border: "none",
                cursor: "pointer",
              }}
            >
              {teamCode ? `Gameday Room: ${teamCode}` : "Gameday Room"}
            </button>

            {teamCode && (
              <div style={{ marginTop: 8, color: "#d1d5db", fontSize: 12 }}>
                Coaches in room: {roomCoaches.length}
              </div>
            )}
          </div>
          <button className="coach-tool-nav-button"
            style={{
              ...buttonBase,
              width: "100%",
              background: showTeamSetup ? "#dc2626" : "#090b10",
              color: "white",
              padding: "8px",
            }}
            onClick={() => {
              const next = !showTeamSetup;
              setShowTeamSetup(next);
              setShowCreateOffenseSet(false);
              setShowManageOffenseSets(false);
              setShowCreatePlay(false);
              setShowManagePlays(false);
              setShowPlayLibrary(false);
              setShowCreateConcept(false);
              setShowManageConcepts(false);
              setShowPlaybooks(false);
              setShowGamePlan(false);
            }}
          >
            Team Setup
          </button>

          <button
            className="coach-tool-nav-button coach-profile-button"
            type="button"
            onClick={openCoachProfile}
            style={{
              ...buttonBase,
              width: "100%",
              background: showCoachProfile ? "#dc2626" : "#090b10",
              color: "white",
              padding: "8px",
            }}
          >
            Profile
          </button>

          {organization && (
            <button
              className="coach-tools-organization-card"
              type="button"
              onClick={() => setShowOrganizationPanel(true)}
              title="View organization details"
              style={{
                width: "100%",
                marginTop: 12,
                padding: 12,
                borderRadius: 14,
                background: "rgba(255,255,255,.05)",
                border: "1px solid rgba(255,255,255,.10)",
                textAlign: "left",
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  color: "#f87171",
                  fontSize: 10,
                  fontWeight: 950,
                  letterSpacing: ".12em",
                  textTransform: "uppercase",
                }}
              >
                Organization
              </div>
              <div
                style={{
                  marginTop: 5,
                  color: "white",
                  fontWeight: 950,
                  lineHeight: 1.25,
                }}
              >
                {organization.team_name}
              </div>
              <div style={{ color: "#9ca3af", fontSize: 12 }}>
                {organization.season} • {organization.role}
              </div>
              {organization.invite_code && (
                <button
                  type="button"
                  onClick={copyOrganizationInviteCode}
                  title="Copy organization invite code"
                  style={{
                    width: "100%",
                    marginTop: 8,
                    padding: "8px",
                    borderRadius: 9,
                    background: "rgba(220,38,38,.18)",
                    color: "#fecaca",
                    border: "1px solid rgba(248,113,113,.28)",
                    fontSize: 12,
                    fontWeight: 950,
                    letterSpacing: ".08em",
                    cursor: "pointer",
                  }}
                >
                  {organizationCodeCopied
                    ? "CODE COPIED"
                    : `Invite: ${organization.invite_code}`}
                </button>
              )}
            </button>
          )}

          <div
            style={{
              marginTop: "auto",
              color: "#9ca3af",
              fontSize: 11,
              lineHeight: 1.7,
              letterSpacing: ".08em",
              textTransform: "uppercase",
            }}
          >
            <div style={{ color: "#ef4444", fontWeight: 900 }}>CoachBoard</div>
            <div>Draw it.</div>
            <div>Share it.</div>
            <div>Win it.</div>
          </div>
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              onClick={handleLogout}
              style={{
                width: "100%",
                padding: "12px 14px",
                borderRadius: 14,
                background: "linear-gradient(180deg, #ef4444 0%, #991b1b 100%)",
                color: "white",
                border: "1px solid rgba(248,113,113,.55)",
                fontWeight: 900,
                cursor: "pointer",
                marginTop: 12,
              }}
            >
              Logout
            </button>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              ...cardStyle,
              minHeight: 94,
              padding: "10px 20px",
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "linear-gradient(180deg, #050505 0%, #090b10 100%)",
              border: "1px solid rgba(239,68,68,0.42)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "radial-gradient(circle at 50% 0%, rgba(239,68,68,.18), transparent 42%)",
                pointerEvents: "none",
              }}
            />

            {/* CENTER: CoachBoard text + motto only */}
            <div
              style={{
                position: "relative",
                zIndex: 2,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                pointerEvents: "none",
                gap: 4,
              }}
            >
              <div
                style={{
                  color: "#ffffff",
                  fontSize: fieldFullscreen ? 42 : 34,
                  fontWeight: 950,
                  letterSpacing: "-0.035em",
                  lineHeight: 0.95,
                  textShadow:
                    "0 0 14px rgba(239,68,68,.32), 0 2px 0 rgba(0,0,0,.7)",
                }}
              >
                CoachBoard
              </div>
              <div
                style={{
                  color: "#d1d5db",
                  fontSize: fieldFullscreen ? 16 : 13,
                  fontWeight: 900,
                  letterSpacing: "0.18em",
                  textTransform: "uppercase",
                  textShadow: "0 0 10px rgba(239,68,68,.20)",
                }}
              >
                Draw it. <span style={{ color: "#ffffff" }}>Share it.</span>{" "}
                <span style={{ color: "#ef4444" }}>Win it.</span>
              </div>
            </div>
          </div>

          <div
            className={fieldFullscreen ? "coachboard-field-fullscreen-shell" : undefined}
            style={{
              ...cardStyle,
              padding: fieldFullscreen ? 0 : 12,
              position: fieldFullscreen ? "fixed" : "relative",
              inset: fieldFullscreen ? 0 : undefined,
              width: fieldFullscreen ? "100dvw" : undefined,
              height: fieldFullscreen ? "100dvh" : undefined,
              minHeight: fieldFullscreen ? "100dvh" : undefined,
              zIndex: fieldFullscreen ? 5000 : undefined,
              background: fieldFullscreen ? "#000" : cardStyle.background,
              overflow: fieldFullscreen ? "hidden" : undefined,
              borderRadius: fieldFullscreen ? 0 : cardStyle.borderRadius,
              border: fieldFullscreen ? "none" : cardStyle.border,
            }}
          >
            {/* Print/export controls sit outside fieldRef so they are never captured. */}
            {!fieldFullscreen && (
              <details
                style={{
                  position: "absolute",
                  top: 18,
                  left: 18,
                  zIndex: 6500,
                  maxWidth: "calc(100% - 170px)",
                }}
              >
                <summary
                  style={{
                    ...buttonBase,
                    background: "#090b10",
                    color: "#ffffff",
                    padding: "8px 12px",
                    listStyle: "none",
                    whiteSpace: "nowrap",
                    fontSize: 13,
                  }}
                >
                  Print / Export ▾
                </summary>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 7,
                    padding: 9,
                    marginTop: 6,
                    borderRadius: 12,
                    background: "#090b10",
                    border: "1px solid rgba(255,255,255,.18)",
                    boxShadow: "0 12px 30px rgba(0,0,0,.4)",
                    minWidth: 165,
                  }}
                >
                  <button
                    type="button"
                    style={{ ...buttonBase, background: "#166534", color: "white", fontSize: 12 }}
                    onClick={printWhiteboard}
                  >
                    Print Whiteboard
                  </button>
                  <button
                    type="button"
                    style={{ ...buttonBase, background: "#1d4ed8", color: "white", fontSize: 12 }}
                    onClick={() => { void downloadWhiteboardPdf(); }}
                    disabled={exportingWhiteboardPdf}
                    title="Download only the current whiteboard as a landscape PDF"
                  >
                    {exportingWhiteboardPdf ? "Creating PDF..." : "Download PDF"}
                  </button>
                </div>
              </details>
            )}
            <button
              style={{
                ...buttonBase,
                position: "absolute",
                top: fieldFullscreen ? 12 : 18,
                right: fieldFullscreen ? 12 : 18,
                zIndex: 6000,
                display: fieldFullscreen ? "none" : "block",
                background: fieldFullscreen ? "rgba(15,23,42,.86)" : "#090b10",
                color: "white",
                padding: "8px 10px",
                backdropFilter: fieldFullscreen ? "blur(8px)" : undefined,
              }}
              onClick={toggleTrueFieldFullscreen}
            >
              {fieldFullscreen ? "Exit Full Screen" : "Full Screen"}
            </button>
            {fieldFullscreen && (
              <>
                <button
                  className="fullscreen-menu-toggle"
                  style={{
                    ...buttonBase,
                    position: "fixed",
                    top: 28,
                    left: 28,
                    zIndex: 2147483647,
                    display: "block",
                    background: showFullscreenQuickToolbar
                      ? "#dc2626"
                      : "rgba(15,23,42,.86)",
                    color: "white",
                    padding: "10px 14px",
                    minWidth: 54,
                    fontSize: 18,
                    lineHeight: 1,
                    backdropFilter: "blur(8px)",
                  }}
                  onClick={() => {
                    if (showFullscreenQuickToolbar) {
                      setShowFullscreenQuickToolbar(false);
                      setShowFullscreenPlayerPanel(false);
                      setShowFullscreenPlayerDetails(false);
                      setShowFullscreenToolsPanel(false);
                    } else {
                      setShowFullscreenQuickToolbar(true);
                    }
                  }}
                  title={
                    showFullscreenQuickToolbar
                      ? "Close all menus"
                      : "Open quick tools"
                  }
                >
                  {showFullscreenQuickToolbar ? "×" : "☰"}
                </button>

                {showFullscreenQuickToolbar && (
                  <div
                    className="fullscreen-quick-toolbar"
                    style={{
                      position: "fixed",
                      top: 28,
                      left: 96,
                      right: 86,
                      zIndex: 2147483646,
                      display: "flex",
                      flexWrap: "nowrap",
                      alignItems: "center",
                      gap: 6,
                      padding: "7px 9px",
                      minHeight: 52,
                      overflowX: "auto",
                      overflowY: "hidden",
                      borderRadius: 16,
                      background: "rgba(15,23,42,.52)",
                      border: "1px solid rgba(255,255,255,.12)",
                      boxShadow: "0 12px 34px rgba(0,0,0,.24)",
                      backdropFilter: "blur(9px)",
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onPointerMove={(e) => e.stopPropagation()}
                    onPointerUp={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      style={{ ...buttonBase, background: "#166534", color: "white", fontSize: 11, whiteSpace: "nowrap" }}
                      onClick={printWhiteboard}
                      title="Print only the whiteboard"
                    >
                      Print
                    </button>
                    <button
                      type="button"
                      style={{ ...buttonBase, background: "#1d4ed8", color: "white", fontSize: 11, whiteSpace: "nowrap" }}
                      onClick={() => { void downloadWhiteboardPdf(); }}
                      disabled={exportingWhiteboardPdf}
                      title="Download only the whiteboard as a landscape PDF"
                    >
                      {exportingWhiteboardPdf ? "Exporting..." : "PDF"}
                    </button>
                    <button
                      style={{
                        ...buttonBase,
                        background: tool === "Move" ? "#dc2626" : "#090b10",
                        color: "white",
                        padding: "8px 10px",
                        fontSize: 11,
                        minWidth: 78,
                      }}
                      onClick={toggleMoveTool}
                      title="Move players"
                    >
                      Move
                    </button>
                    <button
                      style={{
                        ...buttonBase,
                        background:
                          tool === "Draw" && drawingStyle === "solid"
                            ? "#dc2626"
                            : "#090b10",
                        color: "white",
                        padding: "8px 10px",
                        fontSize: 11,
                        minWidth: 78,
                      }}
                      onClick={() => toggleDrawTool("solid")}
                      title="Solid draw"
                    >
                      Solid
                    </button>
                    <button
                      style={{
                        ...buttonBase,
                        background:
                          tool === "Draw" && drawingStyle === "dotted"
                            ? "#dc2626"
                            : "#090b10",
                        color: "white",
                        padding: "8px 10px",
                        fontSize: 11,
                        minWidth: 78,
                      }}
                      onClick={() => toggleDrawTool("dotted")}
                      title="Dotted draw"
                    >
                      Dot
                    </button>
                    <button
                      style={{
                        ...buttonBase,
                        background:
                          tool === "Draw" && drawingStyle === "block"
                            ? "#dc2626"
                            : "#090b10",
                        color: "white",
                        padding: "8px 10px",
                        fontSize: 11,
                        minWidth: 78,
                      }}
                      onClick={() => toggleDrawTool("block")}
                      title="Block draw"
                    >
                      T Block
                    </button>
                    <button
                      style={{
                        ...buttonBase,
                        background:
                          drawingMode === "curve" ? "#dc2626" : "#090b10",
                        color: "white",
                        padding: "8px 9px",
                        fontSize: 11,
                        minWidth: 62,
                      }}
                      onClick={() => toggleDrawMode("curve")}
                      title="Curve feel"
                    >
                      Curve
                    </button>
                    <button
                      style={{
                        ...buttonBase,
                        background:
                          drawingMode === "straight" ? "#dc2626" : "#090b10",
                        color: "white",
                        padding: "8px 9px",
                        fontSize: 11,
                        minWidth: 72,
                      }}
                      onClick={() => toggleDrawMode("straight")}
                      title="Straight feel"
                    >
                      Straight
                    </button>
                    <button
                      style={{
                        ...buttonBase,
                        background: tool === "Zone" ? "#dc2626" : "#090b10",
                        color: "white",
                        padding: "8px 9px",
                        fontSize: 11,
                        minWidth: 70,
                      }}
                      onClick={toggleZoneTool}
                      title="Draw or move zone circle"
                    >
                      Zone
                    </button>
                    <button
                      style={{
                        ...buttonBase,
                        background: tool === "Man" ? "#dc2626" : "#090b10",
                        color: "white",
                        padding: "8px 9px",
                        fontSize: 11,
                        minWidth: 70,
                      }}
                      onClick={toggleManTool}
                      title="Man assignment"
                    >
                      Man
                    </button>
                    <button
                      style={{
                        ...buttonBase,
                        background: undoStack.length
                          ? "#090b10"
                          : "rgba(15,23,42,.45)",
                        color: undoStack.length
                          ? "white"
                          : "rgba(255,255,255,.42)",
                        padding: "8px 9px",
                        fontSize: 11,
                        minWidth: 68,
                        cursor: undoStack.length ? "pointer" : "not-allowed",
                      }}
                      onClick={undoLastAction}
                      disabled={!undoStack.length}
                      title="Undo last drawing action"
                    >
                      Undo
                    </button>
                    <button
                      style={{
                        ...buttonBase,
                        background: selectedFieldItem
                          ? "#7f1d1d"
                          : "rgba(127,29,29,.38)",
                        color: selectedFieldItem
                          ? "white"
                          : "rgba(255,255,255,.45)",
                        padding: "8px 9px",
                        fontSize: 11,
                        minWidth: 72,
                        cursor: selectedFieldItem ? "pointer" : "not-allowed",
                      }}
                      onClick={deleteSelectedFieldItem}
                      disabled={!selectedFieldItem}
                      title="Delete selected route, drawing, or zone"
                    >
                      Delete
                    </button>

                    <div
                      style={{
                        width: 1,
                        alignSelf: "stretch",
                        background: "rgba(255,255,255,.12)",
                        margin: "0 2px",
                      }}
                    />

                    <button
                      style={{
                        ...buttonBase,
                        background: showFullscreenPlayerPanel
                          ? "#dc2626"
                          : "#090b10",
                        color: "white",
                        padding: "8px 10px",
                        fontSize: 11,
                        minWidth: 102,
                      }}
                      onClick={() => {
                        setShowFullscreenPlayerPanel((current) => {
                          const next = !current;
                          if (next) {
                            setShowFullscreenToolsPanel(false);
                          } else {
                            setShowFullscreenPlayerDetails(false);
                          }
                          return next;
                        });
                      }}
                      title="Open player panel"
                    >
                      Player Panel
                    </button>
                    <button
                      style={{
                        ...buttonBase,
                        background: showFullscreenToolsPanel
                          ? "#dc2626"
                          : "#090b10",
                        color: "white",
                        padding: "8px 10px",
                        fontSize: 11,
                        minWidth: 78,
                      }}
                      onClick={() => {
                        setShowFullscreenToolsPanel((current) => {
                          const next = !current;
                          if (next) setShowFullscreenPlayerPanel(false);
                          return next;
                        });
                      }}
                      title="Open coach menus"
                    >
                      Menus
                    </button>
                  </div>
                )}
              </>
            )}
            {fieldFullscreen && showFullscreenPlayerPanel && (
              <div
                style={{
                  ...cardStyle,
                  position: "fixed",
                  top: 92,
                  left: "50%",
                  transform: "translateX(-50%)",
                  width: "min(1040px, calc(100vw - 120px))",
                  height: activePanelTab === "player" ? "92px" : "88px",
                  maxHeight: activePanelTab === "player" ? "92px" : "88px",
                  zIndex: 2147483645,
                  padding: "6px 8px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  overflowY: "hidden",
                  overflowX: "hidden",
                  background:
                    activePanelTab === "player"
                      ? "rgba(15,23,42,.32)"
                      : "rgba(15,23,42,.28)",
                  backdropFilter: "blur(6px)",
                  border: "1px solid rgba(255,255,255,.08)",
                  boxShadow: "0 7px 20px rgba(0,0,0,.14)",
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onPointerMove={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
              >
                {fullscreenPlayerPanelContent}
              </div>
            )}
            {fieldFullscreen && showFullscreenToolsPanel && (
              <div
                style={{
                  ...cardStyle,
                  position: "fixed",
                  top: 90,
                  left: "50%",
                  transform: "translateX(-50%)",
                  width: "min(680px, calc(100vw - 100px))",
                  maxHeight: "190px",
                  zIndex: 2147483645,
                  padding: 9,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  overflowY: "auto",
                  background: "rgba(15,23,42,.56)",
                  backdropFilter: "blur(8px)",
                  border: "1px solid rgba(255,255,255,.12)",
                  boxShadow: "0 14px 38px rgba(0,0,0,.24)",
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onPointerMove={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
              >
                <div style={panelHeaderStyle}>Coach Tools</div>
                <div
                  style={{
                    display: "grid",
                    gap: 6,
                    padding: "8px",
                    background: "rgba(255,255,255,.045)",
                    border: "1px solid rgba(255,255,255,.08)",
                    borderRadius: 14,
                  }}
                >
                  <div
                    style={{
                      ...panelHeaderStyle,
                      color: "#d1d5db",
                      fontSize: 10,
                    }}
                  >
                    View
                  </div>
                  <button
                    style={{
                      ...buttonBase,
                      width: "100%",
                      background:
                        coachFocus === "offense" ? "#dc2626" : "#090b10",
                      color: "white",
                      padding: "8px",
                    }}
                    onClick={() => applyCoachFocus("offense")}
                  >
                    Offense View
                  </button>
                  <button
                    style={{
                      ...buttonBase,
                      width: "100%",
                      background:
                        coachFocus === "defense" ? "#dc2626" : "#090b10",
                      color: "white",
                      padding: "8px",
                    }}
                    onClick={() => applyCoachFocus("defense")}
                  >
                    Defense View
                  </button>
                  <button
                    style={{
                      ...buttonBase,
                      width: "100%",
                      background:
                        coachFocus === "specialTeams" ? "#dc2626" : "#090b10",
                      color: "white",
                      padding: "8px",
                    }}
                    onClick={() => applyCoachFocus("specialTeams")}
                  >
                    Special Teams
                  </button>
                  {coachFocus === "specialTeams" && (
                    <select
                      value={specialTeamsPreset}
                      onChange={(event) =>
                        loadSpecialTeamsPreset(
                          event.target.value as SpecialTeamsPreset,
                        )
                      }
                      style={{
                        ...inputStyle,
                        width: "100%",
                        minHeight: 38,
                        fontWeight: 800,
                      }}
                    >
                      {SPECIAL_TEAMS_PRESETS.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset}
                        </option>
                      ))}
                    </select>
                  )}
                  {coachFocus === "specialTeams" &&
                    footballTeamSize === "9man" &&
                    specialTeamsUsesExpandedField && (
                      <select
                        value={nineManFieldLength}
                        onChange={(event) => {
                          const next =
                            event.target.value as NineManFieldLength;
                          setNineManFieldLength(next);
                        }}
                        style={{
                          ...inputStyle,
                          width: "100%",
                          minHeight: 38,
                          fontWeight: 800,
                        }}
                      >
                        <option value="80">9-Man: 80-Yard Field</option>
                        <option value="100">9-Man: 100-Yard Field</option>
                      </select>
                    )}
                </div>
                <button
                  style={{
                    ...buttonBase,
                    width: "100%",
                    background:
                      showCreateOffenseSet || showManageOffenseSets
                        ? "#dc2626"
                        : "#090b10",
                    color: "white",
                    padding: "8px",
                  }}
                  onClick={() => {
                    const next = !(
                      showCreateOffenseSet || showManageOffenseSets
                    );
                    setShowCreateOffenseSet(next);
                    setShowManageOffenseSets(next);
                    setShowCreatePlay(false);
                    setShowManagePlays(false);
                    setShowPlayLibrary(false);
                    setShowCreateConcept(false);
                    setShowManageConcepts(false);
                    setShowPlaybooks(false);
                    setShowGamePlan(false);
                  }}
                >
                  Formations
                </button>
                <button
                  style={{
                    ...buttonBase,
                    width: "100%",
                    background:
                      showCreatePlay || showManagePlays ? "#dc2626" : "#090b10",
                    color: "white",
                    padding: "8px",
                  }}
                  onClick={() => {
                    const next = !(showCreatePlay || showManagePlays);
                    setShowCreatePlay(next);
                    setShowManagePlays(next);
                    setShowPlayLibrary(next);
                    setShowCreateOffenseSet(false);
                    setShowManageOffenseSets(false);
                    setShowCreateConcept(false);
                    setShowManageConcepts(false);
                    setShowPlaybooks(false);
                    setShowGamePlan(false);
                  }}
                >
                  Plays
                </button>
                <button
                  style={{
                    ...buttonBase,
                    width: "100%",
                    background:
                      showCreateConcept || showManageConcepts
                        ? "#dc2626"
                        : "#090b10",
                    color: "white",
                    padding: "8px",
                  }}
                  onClick={() => {
                    const next = !(showCreateConcept || showManageConcepts);
                    setShowCreateConcept(next);
                    setShowManageConcepts(next);
                    setShowCreateOffenseSet(false);
                    setShowManageOffenseSets(false);
                    setShowCreatePlay(false);
                    setShowManagePlays(false);
                    setShowPlaybooks(false);
                    setShowGamePlan(false);
                  }}
                >
                  Concepts
                </button>
                <button
                  style={{
                    ...buttonBase,
                    width: "100%",
                    background: showPlaybooks ? "#dc2626" : "#090b10",
                    color: "white",
                    padding: "8px",
                  }}
                  onClick={() => {
                    const next = !showPlaybooks;
                    setShowPlaybooks(next);
                    setShowCreateOffenseSet(false);
                    setShowManageOffenseSets(false);
                    setShowCreatePlay(false);
                    setShowManagePlays(false);
                    setShowPlayLibrary(false);
                    setShowCreateConcept(false);
                    setShowManageConcepts(false);
                    setShowGamePlan(false);
                  }}
                >
                  Playbooks
                </button>
                <button
                  style={{
                    ...buttonBase,
                    width: "100%",
                    background: showGamePlan ? "#dc2626" : "#090b10",
                    color: "white",
                    padding: "8px",
                  }}
                  onClick={() => {
                    const next = !showGamePlan;
                    setShowGamePlan(next);
                    setShowCreateOffenseSet(false);
                    setShowManageOffenseSets(false);
                    setShowCreatePlay(false);
                    setShowManagePlays(false);
                    setShowPlayLibrary(false);
                    setShowCreateConcept(false);
                    setShowManageConcepts(false);
                    setShowPlaybooks(false);
                    setShowTeamSetup(false);
                  }}
                >
                  Game Plan
                </button>
                <button
                  style={{
                    ...buttonBase,
                    width: "100%",
                    background: showTeamSetup ? "#dc2626" : "#090b10",
                    color: "white",
                    padding: "8px",
                  }}
                  onClick={() => {
                    const next = !showTeamSetup;
                    setShowTeamSetup(next);
                    setShowCreateOffenseSet(false);
                    setShowManageOffenseSets(false);
                    setShowCreatePlay(false);
                    setShowManagePlays(false);
                    setShowPlayLibrary(false);
                    setShowCreateConcept(false);
                    setShowManageConcepts(false);
                    setShowPlaybooks(false);
                    setShowGamePlan(false);
                  }}
                >
                  Team Setup
                </button>
              </div>
            )}
            <div
              ref={fieldRef}
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                if (tool === "Draw") startDrawing(e.clientX, e.clientY);
                if (tool === "Zone") startZoneCircle(e.clientX, e.clientY);
                if (tool === "Select") clearActiveTool();
              }}
              onWheel={(e) => {
                if (!selectedZoneId) return;
                e.preventDefault();
                updateSelectedZoneRadius(
                  (selectedZone?.radius ?? 5.8) + (e.deltaY > 0 ? -0.75 : 0.75),
                );
              }}
              className={fieldFullscreen ? "coachboard-fullscreen-field-surface" : undefined}
              style={{
                position: "relative",
                width: fieldFullscreen ? "100%" : "100%",
                height: fieldFullscreen ? "100%" : undefined,
                minHeight: fieldFullscreen ? "100%" : undefined,
                aspectRatio: fieldFullscreen
                  ? undefined
                  : specialTeamsUsesExpandedField
                    ? specialTeamsUsesHighSchoolFocusedKickoff
                      ? "8 / 12"
                      : specialTeamsPlayableYards === 80
                        ? "8 / 16"
                        : "8 / 18"
                    : "10 / 11",
                maxHeight: fieldFullscreen
                  ? undefined
                  : specialTeamsUsesExpandedField
                    ? "92vh"
                    : "78vh",
                margin: fieldFullscreen ? 0 : undefined,
                borderRadius: fieldFullscreen ? 0 : 28,
                overflow: "hidden",
                background: fieldSurfaceColor,
                touchAction: "none",
                userSelect: "none",
                WebkitUserSelect: "none",
                WebkitTouchCallout: "none",
                cursor: fieldCursor(),
                boxShadow: fieldFullscreen
                  ? "0 24px 80px rgba(0,0,0,.65), inset 0 0 0 1px rgba(255,255,255,.14)"
                  : undefined,
              }}
            >
              {tool !== "Select" && (
                <div data-coachboard-export-exclude="true"
                  style={{
                    position: "absolute",
                    left: "50%",
                    bottom:
                      fieldFullscreen && showGamePlan && selectedGamePlanId
                        ? 72
                        : fieldFullscreen
                          ? 18
                          : 12,
                    transform: "translateX(-50%)",
                    zIndex: 7000,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    background: "rgba(3,7,18,.82)",
                    border: "1px solid rgba(248,113,113,.35)",
                    borderRadius: 999,
                    padding: "6px 10px",
                    color: "white",
                    fontSize: 12,
                    fontWeight: 900,
                    letterSpacing: ".06em",
                    pointerEvents: "auto",
                    backdropFilter: "blur(8px)",
                  }}
                >
                  <span style={{ color: "#f87171" }}>{activeToolLabel}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      clearActiveTool();
                    }}
                    style={{
                      border: "none",
                      background: "transparent",
                      color: "white",
                      cursor: "pointer",
                      fontWeight: 950,
                    }}
                  >
                    ×
                  </button>
                </div>
              )}
              {fieldFullscreen && showGamePlan && selectedGamePlanId && (
                <div data-coachboard-export-exclude="true"
                  style={{
                    position: "absolute",
                    left: "50%",
                    bottom: 18,
                    transform: "translateX(-50%)",
                    zIndex: 7000,
                    display: "flex",
                    gap: 6,
                    alignItems: "center",
                    background: "rgba(3,7,18,.82)",
                    border: "1px solid rgba(255,255,255,.16)",
                    borderRadius: 16,
                    padding: "5px 8px",
                  }}
                >
                  <button
                    style={{
                      ...buttonBase,
                      background: "#090b10",
                      color: "white",
                    }}
                    onClick={previousGamePlanPlay}
                  >
                    ◀
                  </button>
                  <div
                    style={{
                      color: "white",
                      fontWeight: 800,
                      fontSize: 12,
                      textAlign: "center",
                    }}
                  >
                    {currentGamePlanIndex + 1} /{" "}
                    {gamePlans.find((p) => p.id === selectedGamePlanId)?.playIds
                      .length || 0}
                  </div>
                  <button
                    style={{
                      ...buttonBase,
                      background: "#dc2626",
                      color: "white",
                    }}
                    onClick={nextGamePlanPlay}
                  >
                    ▶
                  </button>
                </div>
              )}
              {fieldFullscreen && showGamePlan && selectedGamePlanId && (
                <div data-coachboard-export-exclude="true"
                  style={{
                    position: "absolute",
                    left: 18,
                    top: 18,
                    zIndex: 7000,
                    background: "rgba(3,7,18,.82)",
                    border: "1px solid rgba(255,255,255,.16)",
                    borderRadius: 14,
                    padding: "8px 12px",
                    color: "white",
                    fontWeight: 900,
                  }}
                >
                  Game Plan Mode
                </div>
              )}
              {/* SIDELINES */}
              {/* REAL FIELD BOUNDARY: thick sidelines + end lines */}
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: 0,
                  width: "10px",
                  background: fieldBoundaryColor,
                  zIndex: 100,
                  pointerEvents: "none",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  right: 0,
                  width: "10px",
                  background: fieldBoundaryColor,
                  zIndex: 100,
                  pointerEvents: "none",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: "10px",
                  background: fieldBoundaryColor,
                  zIndex: 100,
                  pointerEvents: "none",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  bottom: 0,
                  left: 0,
                  right: 0,
                  height: "10px",
                  background: fieldBoundaryColor,
                  zIndex: 100,
                  pointerEvents: "none",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  insetInline: 0,
                  top: 0,
                  height: `${artworkEndZonePct}%`,
                  background: fieldEndZoneColor,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 900,
                  fontSize: endzoneFontPx,
                  letterSpacing: endzoneLetterSpacing,
                  color: fieldEndZoneTextColor,
                  textShadow: "0 2px 8px rgba(0,0,0,.35)",
                  zIndex: 1,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  paddingInline: fieldFullscreen ? 48 : 20,
                }}
              >
                {(teamBranding.mascot || "COACHBOARD").toUpperCase()}
              </div>
              {/* Goal line: same thickness as regular yard marker */}
              <div
                style={{
                  position: "absolute",
                  left: "0%",
                  right: "0%",
                  height: 2,
                  background: fieldHashLineColor,
                  top: `${artworkEndZonePct}%`,
                  zIndex: 998,
                  pointerEvents: "none",
                }}
              />
              {/* Major yard lines every 5 yards */}
              {Array.from({
                length: specialTeamsUsesExpandedField ? focusedSpecialTeamsPlayableYards / 5 + 1 : 11,
              }).map((_, i) => (
                <div
                  key={i}
                  style={{
                    position: "absolute",
                    left: "0%",
                    right: "0%",
                    height: 2,
                    background: fieldMajorLineColor,
                    top: `${
                      artworkEndZonePct +
                      i *
                        (artworkPlayablePct /
                          (specialTeamsUsesExpandedField ? focusedSpecialTeamsPlayableYards / 5 : 10))
                    }%`,
                    zIndex: 3,
                  }}
                />
              ))}
              {/* Real field-style hash marks: sideline ticks + inside hashes every yard */}
              {Array.from({
                length: specialTeamsUsesExpandedField ? focusedSpecialTeamsPlayableYards + 1 : 51,
              }).map((_, i) => {
                const y =
                  artworkEndZonePct +
                  i * (artworkPlayablePct / artworkPlayableYards);
                const isFive = i % 5 === 0;
                return (
                  <React.Fragment key={i}>
                    <div
                      style={{
                        position: "absolute",
                        left: "10px",
                        width: isFive ? 18 : 10,
                        height: 1,
                        background: fieldHashLineColor,
                        top: `${y}%`,
                        zIndex: 4,
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        right: "10px",
                        width: isFive ? 18 : 10,
                        height: 1,
                        background: fieldHashLineColor,
                        top: `${y}%`,
                        zIndex: 4,
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        left: `${activeFieldHash.left}%`,
                        width: isFive ? 16 : 11,
                        height: 1,
                        background: fieldHashLineColor,
                        top: `${y}%`,
                        transform: "translateX(-50%)",
                        zIndex: 4,
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        left: `${activeFieldHash.right}%`,
                        width: isFive ? 16 : 11,
                        height: 1,
                        background: fieldHashLineColor,
                        top: `${y}%`,
                        transform: "translateX(-50%)",
                        zIndex: 4,
                      }}
                    />
                  </React.Fragment>
                );
              })}
              {/* Yard numbers */}
              {(specialTeamsUsesExpandedField
                ? specialTeamsUsesHighSchoolFocusedKickoff
                  ? Array.from(
                      {
                        length:
                          Math.floor(
                            focusedSpecialTeamsPlayableYards / 10,
                          ),
                      },
                      (_, index) => (index + 1) * 10,
                    )
                  : Array.from(
                      {
                        length:
                          Math.floor(specialTeamsPlayableYards / 10) - 1,
                      },
                      (_, index) => (index + 1) * 10,
                    )
                : [10, 20, 30, 40, 50]
              ).map((yard) => {
                const midfield = specialTeamsPlayableYards / 2;
                const displayYard =
                  specialTeamsUsesExpandedField && yard > midfield
                    ? specialTeamsPlayableYards - yard
                    : yard;

                return (
                  <React.Fragment key={yard}>
                    <div
                      style={{
                        position: "absolute",
                        left: "14%",
                        top: `${artworkYFromYards(yard)}%`,
                        transform: "translate(-50%,-50%) rotate(90deg)",
                        fontWeight: 900,
                        fontSize: fieldFullscreen ? 34 : 24,
                        color: fieldNumberColor,
                        zIndex: 5,
                      }}
                    >
                      {displayYard}
                    </div>
                    <div
                      style={{
                        position: "absolute",
                        right: "14%",
                        top: `${artworkYFromYards(yard)}%`,
                        transform: "translate(50%,-50%) rotate(-90deg)",
                        fontWeight: 900,
                        fontSize: fieldFullscreen ? 34 : 24,
                        color: fieldNumberColor,
                        zIndex: 5,
                      }}
                    >
                      {displayYard}
                    </div>
                  </React.Fragment>
                );
              })}
              {specialTeamsUsesExpandedField && kickoffRule.dynamic && (
                <>
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${specialTeamsFieldYFromYards(kickoffRule.setupStart)}%`,
                      height: `${
                        specialTeamsFieldYFromYards(kickoffRule.setupEnd) -
                        specialTeamsFieldYFromYards(kickoffRule.setupStart)
                      }%`,
                      background: "rgba(250,204,21,.10)",
                      borderTop: "1px dashed rgba(250,204,21,.65)",
                      borderBottom: "1px dashed rgba(250,204,21,.65)",
                      zIndex: 2,
                      pointerEvents: "none",
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: `${specialTeamsFieldYFromYards(0)}%`,
                      height: `${
                        specialTeamsFieldYFromYards(kickoffRule.landingEnd) -
                        specialTeamsFieldYFromYards(0)
                      }%`,
                      background: "rgba(56,189,248,.07)",
                      borderBottom: "1px dashed rgba(56,189,248,.55)",
                      zIndex: 2,
                      pointerEvents: "none",
                    }}
                  />
                </>
              )}

              {specialTeamsUsesExpandedField &&
                !specialTeamsUsesHighSchoolFocusedKickoff && (
                <>
                  <div
                    style={{
                      position: "absolute",
                      insetInline: 0,
                      bottom: 0,
                      height: `${artworkEndZonePct}%`,
                      background: fieldEndZoneColor,
                      zIndex: 1,
                    }}
                  />
                  <div
                    style={{
                      position: "absolute",
                      left: "0%",
                      right: "0%",
                      height: 2,
                      background: fieldHashLineColor,
                      top: `${100 - artworkEndZonePct}%`,
                      zIndex: 998,
                      pointerEvents: "none",
                    }}
                  />
                </>
              )}

              <div
                style={{
                  position: "absolute",
                  left: "1%",
                  right: "1%",
                  height: specialTeamsUsesExpandedField ? 2 : 3,
                  background: "#38bdf8",
                  top: losTop,
                  zIndex: 1000,
                  pointerEvents: "none",
                }}
              />

              <svg
                width="100%"
                height="100%"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                style={{
                  position: "absolute",
                  inset: 0,
                  pointerEvents: tool === "Select" ? "auto" : "none",
                  zIndex: 1500,
                  shapeRendering: "geometricPrecision",
                  filter: fieldFullscreen
                    ? "drop-shadow(0 0.7px 1px rgba(0,0,0,.45))"
                    : undefined,
                }}
              >
                {footballTeamSize === "11man" &&
                  coverageBubbles.map((bubble) => {
                    const center = displayPoint(
                      packagePoint(bubble.x, bubble.yardsFromGoal),
                    );
                    const ownerPlayer = bubble.ownerId
                      ? defensePlayers.find(
                          (player) => player.id === bubble.ownerId,
                        )
                      : undefined;
                    const ownerPoint = ownerPlayer
                      ? visiblePlayerPoint(ownerPlayer)
                      : null;
                    return (
                      <g key={bubble.id}>
                        {ownerPoint && (
                          <line
                            x1={boardDisplayX(ownerPoint.x)}
                            y1={ownerPoint.y}
                            x2={boardDisplayX(center.x)}
                            y2={center.y}
                            stroke="rgba(147,197,253,.78)"
                            strokeWidth={Math.max(0.18, lineStroke * 0.48)}
                            strokeDasharray={`${Math.max(
                              0.55,
                              lineStroke * 1.05,
                            )} ${Math.max(0.55, lineStroke * 0.95)}`}
                            strokeLinecap="round"
                          />
                        )}
                        <ellipse
                          cx={boardDisplayX(center.x)}
                          cy={center.y}
                          rx={bubble.width / 2}
                          ry={bubble.height / 2}
                          fill="rgba(59,130,246,.18)"
                          stroke="rgba(147,197,253,.82)"
                          strokeWidth={Math.max(0.18, lineStroke * 0.45)}
                          strokeDasharray={`${Math.max(
                            0.7,
                            lineStroke * 1.6,
                          )} ${Math.max(0.7, lineStroke * 1.25)}`}
                        />
                        <text
                          x={boardDisplayX(center.x)}
                          y={center.y - (fieldFullscreen ? 0.9 : 0.7)}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill="white"
                          fontSize={fieldFullscreen ? 1.9 : 1.45}
                          fontWeight={950}
                          style={{
                            letterSpacing: ".04em",
                            pointerEvents: "none",
                          }}
                        >
                          {bubble.owner}
                        </text>
                        <text
                          x={boardDisplayX(center.x)}
                          y={center.y + (fieldFullscreen ? 1.25 : 0.95)}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill="rgba(219,234,254,.92)"
                          fontSize={fieldFullscreen ? 1.55 : 1.15}
                          fontWeight={850}
                          style={{ letterSpacing: ".03em" }}
                        >
                          {bubble.label}
                        </text>
                      </g>
                    );
                  })}

                {zoneAssignments.map((zone) => {
                  const defender = defensePlayers.find(
                    (p) => p.id === zone.defenderId,
                  );
                  if (!defender) return null;
                  const defenderPoint = visiblePlayerPoint(defender);
                  const isSelectedZone = selectedZoneId === zone.id;
                  return (
                    <g key={`zone-${zone.id}`}>
                      <line
                        x1={boardDisplayX(defenderPoint.x)}
                        y1={defenderPoint.y}
                        x2={boardDisplayX(zone.x)}
                        y2={zone.y}
                        stroke="rgba(147,197,253,.82)"
                        strokeWidth={Math.max(0.18, lineStroke * 0.5)}
                        strokeDasharray={`${Math.max(
                          0.55,
                          lineStroke * 1.05,
                        )} ${Math.max(0.55, lineStroke * 0.95)}`}
                        strokeLinecap="round"
                      />
                      const isReadKey =
                      defensiveReadPlayerIds.includes(player.id); const isCenter
                      = player.position === &quot;something&quot;;
                      <circle
                        cx={boardDisplayX(zone.x)}
                        cy={zone.y}
                        r={zone.radius}
                        fill={
                          isSelectedZone
                            ? "rgba(59,130,246,.30)"
                            : "rgba(59,130,246,.18)"
                        }
                        stroke={
                          isSelectedZone
                            ? "rgba(255,255,255,.95)"
                            : "rgba(147,197,253,.86)"
                        }
                        strokeWidth={
                          isSelectedZone
                            ? Math.max(0.28, lineStroke * 0.7)
                            : Math.max(0.18, lineStroke * 0.45)
                        }
                        strokeDasharray={`${Math.max(
                          0.7,
                          lineStroke * 1.6,
                        )} ${Math.max(0.7, lineStroke * 1.25)}`}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          startZoneDrag(zone, e.clientX, e.clientY);
                        }}
                        style={{
                          pointerEvents: "auto",
                          cursor:
                            zoneDrag?.id === zone.id ? "grabbing" : "grab",
                        }}
                      />
                      <text
                        x={boardDisplayX(zone.x)}
                        y={zone.y}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill="white"
                        stroke="rgba(0,0,0,.65)"
                        strokeWidth={0.14}
                        paintOrder="stroke"
                        fontSize={fieldFullscreen ? 1.55 : 1.15}
                        fontWeight={950}
                        style={{
                          letterSpacing: ".04em",
                          pointerEvents: "none",
                        }}
                      >
                        {defender.position}
                      </text>
                    </g>
                  );
                })}

                {Object.entries(manAssignments).map(
                  ([defenderId, offensiveId]) => {
                    const defender = defensePlayers.find(
                      (p) => p.id === defenderId,
                    );
                    const offensive = offensePlayers.find(
                      (p) => p.id === offensiveId,
                    );
                    if (!defender || !offensive) return null;
                    const a = visiblePlayerPoint(defender);
                    const b = visiblePlayerPoint(offensive);
                    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                    return (
                      <g key={`man-${defenderId}-${offensiveId}`}>
                        <line
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            selectFieldItem({ type: "man", id: defenderId });
                          }}
                          style={{ cursor: "pointer" }}
                          x1={boardDisplayX(a.x)}
                          y1={a.y}
                          x2={boardDisplayX(b.x)}
                          y2={b.y}
                          stroke={
                            selectedFieldItem?.type === "man" &&
                            selectedFieldItem.id === defenderId
                              ? "#facc15"
                              : "rgba(239,68,68,.95)"
                          }
                          strokeWidth={Math.max(0.35, lineStroke * 0.95)}
                          strokeDasharray={`${Math.max(
                            0.8,
                            lineStroke * 1.7,
                          )} ${Math.max(0.8, lineStroke * 1.4)}`}
                          strokeLinecap="round"
                        />
                        <line
                          x1={boardDisplayX(a.x)}
                          y1={a.y}
                          x2={boardDisplayX(b.x)}
                          y2={b.y}
                          stroke="transparent"
                          strokeWidth={6}
                          pointerEvents="stroke"
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            selectFieldItem({ type: "man", id: defenderId });
                          }}
                          style={{ cursor: "pointer" }}
                        />
                      </g>
                    );
                  },
                )}

                {drawnLines.map((line) => {
                  const isBlock = line.style === "block";

                  // Block lines now follow the exact same drawing rules as the other draw tools:
                  // free-draw while moving, auto-straighten on release if mostly straight,
                  // and keep curves when the coach clearly draws a curve.
                  // Render from cleaned points even while drawing.
                  // This prevents freehand outs/ins/corners from showing rounded quadratic breaks.
                  // If the stroke fits one straight line, it renders straight.
                  // If it fits two straight segments, it renders as a straight polyline break.
                  // Only true curves keep the smoothed path rendering.
                  const cleanup =
                    line.mode === "curve"
                      ? cleanCurvedDrawnPoints
                      : cleanDrawnPoints;
                  const linePlayer = line.playerId
                    ? [...offensePlayers, ...defensePlayers].find(
                        (p) => p.id === line.playerId,
                      )
                    : null;
                  const anchoredPoints = anchoredDrawingPoints(line, linePlayer ?? null);
                  const canonicalPoints =
                    anchoredPoints.length > 2 ? cleanup(anchoredPoints) : anchoredPoints;
                  const renderedPoints = canonicalPoints.map(displayPoint);
                  const visualPoints = renderedPoints.map(boardDisplayPoint);
                  const cap =
                    isBlock && renderedPoints.length > 1
                      ? blockTCap(visualPoints, blockCapSize)
                      : null;
                  const isDotted = line.style === "dotted";
                  const arrow =
                    !isBlock && renderedPoints.length > 1
                      ? drawLineArrow(
                          visualPoints,
                          arrowSize * (isDotted ? 1.55 : 1.12),
                        )
                      : null;
                  const path =
                    line.mode === "curve"
                      ? smoothPath(visualPoints)
                      : straightPath(visualPoints);
                  const isSelectedDrawing =
                    selectedFieldItem?.type === "drawnLine" &&
                    selectedFieldItem.id === line.id;
                  const drawingColorForDisplay = linePlayer
                    ? getDefaultPlayerColor(
                        linePlayer,
                        fieldBlackWhiteMode,
                        teamBranding
                      )
                    : line.color ?? (isBlock ? "#090b10" : "#facc15");

                  return (
                    <g key={line.id}>
                      <path
                        d={path}
                        fill="none"
                        stroke={
                          isSelectedDrawing ? "#38bdf8" : drawingColorForDisplay
                        }
                        strokeWidth={
                          isSelectedDrawing
                            ? Math.max(
                                isBlock
                                  ? blockStroke
                                  : isDotted
                                    ? dottedStroke
                                    : routeStroke,
                                isDotted
                                  ? dottedStroke * 1.18
                                  : lineStroke * 1.25,
                              )
                            : isBlock
                              ? blockStroke
                              : isDotted
                                ? dottedStroke
                                : routeStroke
                        }
                        strokeLinecap={isDotted ? "round" : "butt"}
                        strokeLinejoin="miter"
                        strokeDasharray={isDotted ? dashPattern : undefined}
                        shapeRendering="geometricPrecision"
                      />
                      <path
                        d={path}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={Math.max(2, lineStroke)}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        pointerEvents="stroke"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture(e.pointerId);

                          // A drawn line can always be grabbed and reshaped
                          // directly, regardless of which toolbar tool is active.
                          startLineEdit(
                            line,
                            renderedPoints,
                            e.clientX,
                            e.clientY,
                          );
                        }}
                        style={{
                          cursor: lineEditDrag?.lineId === line.id
                            ? "grabbing"
                            : "grab",
                        }}
                      />
                      {cap && (
                        <>
                          <line
                            x1={cap.a.x}
                            y1={cap.a.y}
                            x2={cap.b.x}
                            y2={cap.b.y}
                            stroke={drawingColorForDisplay}
                            strokeWidth={blockCapStroke}
                            strokeLinecap="butt"
                            shapeRendering="geometricPrecision"
                          />
                        </>
                      )}
                      {arrow && (
                        <>
                          <polygon
                            points={arrowPolygonPoints(arrow)}
                            fill={drawingColorForDisplay}
                            stroke={fieldBlackWhiteMode ? "#111827" : "#ffffff"}
                            strokeWidth={isDotted ? 0.22 : 0.16}
                            strokeLinejoin="round"
                            shapeRendering="geometricPrecision"
                          />
                        </>
                      )}
                    </g>
                  );
                })}
                {routes.map((route) => {
                  const player = offensePlayers.find(
                    (p) => p.id === route.playerId,
                  );
                  const qb = offensePlayers.find(
                    (p) => p.id === "qb" || p.position === "QB",
                  );
                  if (!player) return null;
                  const qbPoint = qb
                    ? { x: qb.x, y: fieldYFromYards(qb.yardsFromGoal) }
                    : undefined;
                  const { polyline } = getRoutePoints(player, route, qbPoint);
                  const displayPolyline = polyline.map(displayPoint).map(boardDisplayPoint);
                  const arrow = routeArrow(displayPolyline, arrowSize);
                  const routePoints = displayPolyline
                    .map((point) => `${point.x},${point.y}`)
                    .join(" ");
                  const isSelectedRoute =
                    selectedFieldItem?.type === "route" &&
                    selectedFieldItem.id === route.playerId;
                  const routeColorForDisplay = getDefaultPlayerColor(
                    player,
                    fieldBlackWhiteMode,
                    teamBranding
                  );

                  return (
                    <g key={route.playerId}>
                      {/* Clean straight routes: polyline keeps hard route breaks while geometricPrecision keeps edges anti-aliased instead of pixelated. */}
                      <polyline
                        points={routePoints}
                        fill="none"
                        stroke={
                          isSelectedRoute ? "#38bdf8" : routeColorForDisplay
                        }
                        strokeWidth={
                          isSelectedRoute
                            ? Math.max(routeStroke, lineStroke * 1.25)
                            : routeStroke
                        }
                        strokeLinecap="butt"
                        strokeLinejoin="miter"
                        strokeMiterlimit={10}
                        shapeRendering="geometricPrecision"
                      />
                      <polyline
                        points={routePoints}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={Math.max(2, lineStroke)}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        pointerEvents="stroke"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          selectFieldItem({
                            type: "route",
                            id: route.playerId,
                          });
                        }}
                        style={{ cursor: "pointer" }}
                      />
                      <polygon
                        points={arrowPolygonPoints(arrow)}
                        fill={isSelectedRoute ? "#38bdf8" : routeColorForDisplay}
                        stroke="none"
                        shapeRendering="geometricPrecision"
                      />
                    </g>
                  );
                })}
              </svg>

              {defensePlayers.map((player) => {
                const isReadPlayer = defensiveReadPlayerIds.includes(player.id);
                const playerFillColor = getDefaultPlayerColor(
                  player,
                  fieldBlackWhiteMode,
                  teamBranding
                );
                const playerTextColor = getPlayerTextColor(player, playerFillColor);
                const playerOutlineColor = getPlayerDefaultBorderColor(
                  player,
                  playerFillColor
                );

                return (
                  <button
                    key={player.id}
                    data-coachboard-player-label="true"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);

                      if (tool === "Move") {
                        setDraggingId(player.id);
                        setDraggingSide("defense");
                        return;
                      }

                      // Long-press is available in every mode, including Draw.
                      beginPlayerLongPress(
                        player.id,
                        "defense",
                        e.pointerId,
                        e.clientX,
                        e.clientY,
                      );
                    }}
                    onClick={() => {
                      if (suppressNextPlayerClickRef.current) {
                        suppressNextPlayerClickRef.current = false;
                        return;
                      }

                      setSelectedFieldItem(null);
                      setSelectedPlayerId(player.id);
                      setSelectedSide("defense");
                      setManAssignDefenderId(player.id);
                    }}
                    style={{
                      position: "absolute",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      boxSizing: "border-box",
                      width: playerPx,
                      height: playerPx,
                      borderRadius: isReadPlayer
                        ? 0
                        : Math.max(3, playerPx * 0.16),
                      clipPath: isReadPlayer
                        ? "polygon(50% 0%, 0% 100%, 100% 100%)"
                        : "none",
                      background: playerFillColor,
                      color: playerTextColor,
                      fontWeight: 950,
                      fontSize: getPlayerLabelFontSize(
                        player.position,
                        playerFontPx,
                        isReadPlayer,
                      ),
                      lineHeight: 1,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "clip",
                      padding: 0,
                      letterSpacing:
                        player.position.trim().length >= 4
                          ? "-0.04em"
                          : "normal",
                      left: `${boardDisplayX(player.x)}%`,
                      top: playerTop(player),
                      transform: `translate(-50%,-50%) scale(${visualPlayerScale})`,
                      transformOrigin: "center center",
                      border:
                        selectedSide === "defense" && selectedPlayerId === player.id
                          ? `${selectedPlayerBorderPx}px solid #facc15`
                          : `${playerBorderPx}px solid ${playerOutlineColor}`,
                      cursor:
                        tool === "Move"
                          ? "grab"
                          : tool === "Draw"
                            ? "crosshair"
                            : "pointer",
                      zIndex:
                        selectedSide === "defense" &&
                        selectedPlayerId === player.id
                          ? 2500
                          : 2000,
                      boxShadow: `0 ${playerPx * 0.12}px ${
                        playerPx * 0.38
                      }px rgba(0,0,0,.6)`,
                      touchAction: "none",
                      userSelect: "none",
                      WebkitUserSelect: "none",
                    }}
                  >
                    {player.position}
                  </button>
                );
              })}
              {offensePlayers.map((player) => (
                <button
                  key={player.id}
                  data-coachboard-player-label="true"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);

                    if (tool === "Move") {
                      setDraggingId(player.id);
                      setDraggingSide("offense");
                      return;
                    }

                    // Long-press is available in every mode, including Draw.
                    beginPlayerLongPress(
                      player.id,
                      "offense",
                      e.pointerId,
                      e.clientX,
                      e.clientY,
                    );
                  }}
                  onClick={() => {
                    if (suppressNextPlayerClickRef.current) {
                      suppressNextPlayerClickRef.current = false;
                      return;
                    }

                    if (tool === "Man") {
                      setManAssignOffenseId(player.id);
                      const nextAssignments = {
                        ...manAssignments,
                        [manAssignDefenderId]: player.id,
                      };

                      setManAssignments(nextAssignments);

                      realtimeChannelRef.current?.send({
                        type: "broadcast",
                        event: "board-event",
                        payload: {
                          type: "SET_MAN_ASSIGNMENTS",
                          manAssignments: nextAssignments,
                        },
                      });
                      return;
                    }
                    setSelectedFieldItem(null);
                    setSelectedPlayerId(player.id);
                    setSelectedSide("offense");
                    const existing = routes.find(
                      (r) => r.playerId === player.id,
                    );
                    if (existing) {
                      setRouteType(existing.routeType);
                      setBreakDepth(existing.breakDepth);
                      setFinishDepth(existing.finishDepth);
                      setRouteColor(
                        existing.color ??
                          getDefaultPlayerColor(
                            player,
                            fieldBlackWhiteMode,
                            teamBranding
                          )
                      );
                    } else {
                      setRouteColor(
                        getDefaultPlayerColor(
                          player,
                          fieldBlackWhiteMode,
                          teamBranding
                        )
                      );
                    }
                  }}
                  style={{
                    position: "absolute",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxSizing: "border-box",
                    width: playerPx,
                    height: playerPx,
                    borderRadius: "50%",
                    background: getDefaultPlayerColor(
                      player,
                      fieldBlackWhiteMode,
                      teamBranding
                    ),
                    color: getPlayerTextColor(
                      player,
                      getDefaultPlayerColor(
                        player,
                        fieldBlackWhiteMode,
                        teamBranding
                      )
                    ),
                    fontWeight: 900,
                    fontSize: getPlayerLabelFontSize(
                      player.position,
                      playerFontPx,
                    ),
                    lineHeight: 1,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "clip",
                    padding: 0,
                    letterSpacing:
                      player.position.trim().length >= 4
                        ? "-0.04em"
                        : "normal",
                    left: `${boardDisplayX(player.x)}%`,
                    top:
                      fieldFullscreen &&
                      player.side === "offense" &&
                      player.onLOS
                        ? `calc(${playerTop(player)} + ${visualPlayerPx / 4}px)`
                        : playerTop(player),
                    transform: `translate(-50%,-50%) scale(${visualPlayerScale})`,
                    transformOrigin: "center center",
                    border:
                      selectedSide === "offense" &&
                      selectedPlayerId === player.id
                        ? `${selectedPlayerBorderPx}px solid #facc15`
                        : `${playerBorderPx}px solid ${getPlayerDefaultBorderColor(
                            player,
                            getDefaultPlayerColor(
                              player,
                              fieldBlackWhiteMode,
                              teamBranding
                            )
                          )}`,
                    cursor:
                      tool === "Move"
                        ? "grab"
                        : tool === "Draw"
                          ? "crosshair"
                          : "pointer",
                    zIndex:
                      selectedSide === "offense" &&
                      selectedPlayerId === player.id
                        ? 2500
                        : 2000,
                    boxShadow: `0 ${playerPx * 0.12}px ${
                      playerPx * 0.38
                    }px rgba(0,0,0,.6)`,
                    touchAction: "none",
                    userSelect: "none",
                    WebkitUserSelect: "none",
                  }}
                >
                  {player.position}
                </button>
              ))}
            </div>
          </div>

          {showCreateOffenseSet && (
            <div style={{ ...cardStyle, padding: 16, display: "grid", gap: 6 }}>
              <div style={{ fontSize: 18, fontWeight: 800 }}>
                Create Offensive Set
              </div>
              <div style={{ color: "#9ca3af", fontSize: 13 }}>
                Move the offensive players, name the set, then save it. This
                panel stays open so you can create sets back-to-back.
              </div>
              <label
                style={{
                  display: "grid",
                  gap: 6,
                  color: "#d1d5db",
                  fontSize: 13,
                }}
              >
                Save to Folder
                <select
                  value={selectedLibraryFolderId}
                  onChange={(e) => setSelectedLibraryFolderId(e.target.value)}
                  style={{
                    width: "100%",
                    background: "#090b10",
                    border: "1px solid rgba(255,255,255,.12)",
                    borderRadius: 12,
                    color: "white",
                    padding: "10px 12px",
                  }}
                >
                  <option value="root">My Plays</option>
                  {visiblePlayFolders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}{" "}
                      {folder.shareScope === "team"
                        ? "· Team"
                        : folder.shareScope === "shared"
                          ? "· Shared"
                          : ""}
                    </option>
                  ))}
                </select>
              </label>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: 6,
                }}
              >
                <input
                  value={customPresetName}
                  onChange={(e) => setCustomPresetName(e.target.value)}
                  placeholder="Example: Gun Trips Bunch"
                  style={{
                    width: "100%",
                    background: "#090b10",
                    border: "1px solid rgba(255,255,255,.12)",
                    borderRadius: 12,
                    color: "white",
                    padding: "10px 12px",
                  }}
                />
                <button
                  style={{
                    ...buttonBase,
                    background: "#dc2626",
                    color: "white",
                  }}
                  onClick={saveCustomOffensePreset}
                >
                  Save Set
                </button>
              </div>
            </div>
          )}

          {showManageOffenseSets && (
            <div style={{ ...cardStyle, padding: 16, display: "grid", gap: 6 }}>
              <div style={{ fontSize: 18, fontWeight: 800 }}>
                Manage Offensive Sets
              </div>
              <div style={{ color: "#9ca3af", fontSize: 13 }}>
                System presets always reload for new users. Your custom presets
                save only in your browser. Drag Top 5 cards to reorder them.
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <div style={{ color: "#d1d5db", fontSize: 12 }}>
                  SYSTEM = base app preset · MY = coach-created preset
                </div>
                <button
                  style={{
                    ...buttonBase,
                    background: "#7f1111",
                    color: "white",
                    padding: "8px 10px",
                  }}
                  onClick={resetToSystemPresets}
                >
                  Reset to System
                </button>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: 8,
                }}
              >
                {sortedOffensePresets.map((preset) => (
                  <div
                    key={preset.id}
                    draggable={!!preset.isMain}
                    onDragStart={() => setDraggedTopPresetId(preset.id)}
                    onDragOver={(e) => {
                      if (preset.isMain) e.preventDefault();
                    }}
                    onDrop={() => {
                      if (draggedTopPresetId && preset.isMain)
                        reorderTopFive(draggedTopPresetId, preset.id);
                      setDraggedTopPresetId(null);
                    }}
                    onDragEnd={() => setDraggedTopPresetId(null)}
                    style={{
                      background: "#090b10",
                      borderRadius: 12,
                      padding: 8,
                      display: "grid",
                      gap: 6,
                      opacity: draggedTopPresetId === preset.id ? 0.55 : 1,
                      border: preset.isMain
                        ? "1px solid rgba(37,99,235,.7)"
                        : "1px solid rgba(255,255,255,.08)",
                      cursor: preset.isMain ? "grab" : "default",
                    }}
                  >
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr auto",
                        gap: 6,
                        alignItems: "center",
                      }}
                    >
                      <input
                        disabled={preset.isSystem}
                        value={preset.name}
                        onChange={(e) =>
                          renameCustomOffensePreset(preset.id, e.target.value)
                        }
                        style={{
                          width: "100%",
                          background: "#090b10",
                          border: "1px solid rgba(255,255,255,.12)",
                          borderRadius: 8,
                          color: "white",
                          padding: "8px 10px",
                          opacity: preset.isSystem ? 0.7 : 1,
                        }}
                      />
                      <span
                        style={{
                          fontSize: 11,
                          background: preset.isSystem ? "#ef4444" : "#b91c1c",
                          color: "white",
                          borderRadius: 999,
                          padding: "4px 7px",
                          fontWeight: 800,
                        }}
                      >
                        {preset.isSystem ? "SYSTEM DEFAULT" : "MY"}
                      </span>
                    </div>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr 1fr",
                        gap: 6,
                      }}
                    >
                      <button
                        style={{
                          ...buttonBase,
                          padding: "8px",
                          background: preset.isMain ? "#dc2626" : "#2a303b",
                          color: "white",
                        }}
                        onClick={() => toggleMainOffensePreset(preset.id)}
                      >
                        {preset.isMain ? "Remove Top 5" : "Add Top 5"}
                      </button>
                      <button
                        disabled={preset.isSystem}
                        style={{
                          ...buttonBase,
                          padding: "8px",
                          background: preset.isSystem ? "#1f242e" : "#2a303b",
                          color: "white",
                          opacity: preset.isSystem ? 0.55 : 1,
                        }}
                        onClick={() => overwriteCustomOffensePreset(preset.id)}
                      >
                        Update
                      </button>
                      <button
                        style={{
                          ...buttonBase,
                          padding: "8px",
                          background: "#7f1111",
                          color: "white",
                          opacity: 1,
                        }}
                        onClick={() => deleteCustomOffensePreset(preset.id)}
                        title={
                          preset.isSystem
                            ? "Remove this system formation from your CoachBoard setup"
                            : "Delete this formation"
                        }
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {showCreatePlay && (
            <div style={{ ...cardStyle, padding: 16, display: "grid", gap: 6 }}>
              <div style={{ fontSize: 18, fontWeight: 800 }}>Create Play</div>
              <div style={{ color: "#9ca3af", fontSize: 13 }}>
                Save the whole board: offense, defense, routes, blocking, and
                drawing lines.
              </div>
              <div
                style={{
                  background: "#090b10",
                  borderRadius: 12,
                  padding: "10px 12px",
                  color: "#d1d5db",
                  fontSize: 13,
                }}
              >
                Saving under formation:{" "}
                <strong style={{ color: "white" }}>
                  {activeFormation?.name ?? "No formation selected"}
                </strong>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: 6,
                }}
              >
                <input
                  value={savedPlayName}
                  onChange={(e) => setSavedPlayName(e.target.value)}
                  placeholder="Example: Y Corner"
                  style={{
                    width: "100%",
                    background: "#090b10",
                    border: "1px solid rgba(255,255,255,.12)",
                    borderRadius: 12,
                    color: "white",
                    padding: "10px 12px",
                  }}
                />
                <button
                  style={{
                    ...buttonBase,
                    background: "#dc2626",
                    color: "white",
                  }}
                  onClick={savePlay}
                >
                  Save Play
                </button>
              </div>
            </div>
          )}

          {showManagePlays && (
            <div style={{ ...cardStyle, padding: 16, display: "grid", gap: 6 }}>
              <div style={{ fontSize: 18, fontWeight: 800 }}>Manage Plays</div>
              <div style={{ color: "#9ca3af", fontSize: 13 }}>
                No system play presets are included. Coaches only see plays they
                create. Assign each play to a formation so it appears correctly
                inside playbooks.
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: 8,
                }}
              >
                {savedPlays.map((play) => (
                  <div
                    key={play.id}
                    style={{
                      background: "#090b10",
                      borderRadius: 12,
                      padding: 8,
                      display: "grid",
                      gap: 6,
                      border: play.preloadOnOpen
                        ? "1px solid rgba(34,197,94,.8)"
                        : "1px solid rgba(255,255,255,.08)",
                    }}
                  >
                    <input
                      value={play.name}
                      onChange={(e) => renamePlay(play.id, e.target.value)}
                      style={{
                        width: "100%",
                        background: "#090b10",
                        border: "1px solid rgba(255,255,255,.12)",
                        borderRadius: 8,
                        color: "white",
                        padding: "8px 10px",
                      }}
                    />
                    <select
                      value={play.formationId ?? ""}
                      onChange={(e) =>
                        setSavedPlays((current) =>
                          current.map((p) =>
                            p.id === play.id
                              ? {
                                  ...p,
                                  formationId: e.target.value || undefined,
                                }
                              : p,
                          ),
                        )
                      }
                      style={{
                        width: "100%",
                        background: "#090b10",
                        border: "1px solid rgba(255,255,255,.12)",
                        borderRadius: 8,
                        color: "white",
                        padding: "8px 10px",
                      }}
                    >
                      <option value="">No Formation</option>
                      {sortedOffensePresets.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={play.folderId ?? "root"}
                      onChange={(e) =>
                        movePlayToFolder(play.id, e.target.value)
                      }
                      style={{
                        width: "100%",
                        background: "#090b10",
                        border: "1px solid rgba(255,255,255,.12)",
                        borderRadius: 8,
                        color: "white",
                        padding: "8px 10px",
                      }}
                    >
                      <option value="root">My Plays</option>
                      {visiblePlayFolders.map((folder) => (
                        <option key={folder.id} value={folder.id}>
                          {folder.name}{" "}
                          {folder.shareScope === "team"
                            ? "· Team"
                            : folder.shareScope === "shared"
                              ? "· Shared"
                              : ""}
                        </option>
                      ))}
                    </select>
                    <div style={{ color: "#9ca3af", fontSize: 11 }}>
                      {play.shareScope === "team"
                        ? `Team folder: ${play.teamCode ?? teamCode ?? ""}`
                        : play.shareScope === "shared"
                          ? `Shared with ${(play.sharedWithEmails ?? []).join(", ") || "coach"}`
                          : "Private play"}
                    </div>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr 1fr 1fr",
                        gap: 6,
                      }}
                    >
                      <button
                        style={{
                          ...buttonBase,
                          padding: "8px",
                          background: play.preloadOnOpen
                            ? "#b91c1c"
                            : "#2a303b",
                          color: "white",
                        }}
                        onClick={() => setPlayPreload(play.id)}
                      >
                        {play.preloadOnOpen ? "Preload" : "Set Preload"}
                      </button>
                      <button
                        style={{
                          ...buttonBase,
                          padding: "8px",
                          background: "#dc2626",
                          color: "white",
                        }}
                        onClick={() => loadPlay(play.id)}
                      >
                        Load
                      </button>
                      <button
                        style={{
                          ...buttonBase,
                          padding: "8px",
                          background: "#2a303b",
                          color: "white",
                        }}
                        onClick={() => overwritePlay(play.id)}
                      >
                        Update
                      </button>
                      <button
                        style={{
                          ...buttonBase,
                          padding: "8px",
                          background: "#7f1111",
                          color: "white",
                        }}
                        onClick={() => deletePlay(play.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {showPlayLibrary && (
            <div
              style={{ ...cardStyle, padding: 16, display: "grid", gap: 12 }}
            >
              <div style={{ fontSize: 18, fontWeight: 800 }}>Play Library</div>
              <div style={{ color: "#9ca3af", fontSize: 13 }}>
                Organize plays into folders, share a whole folder with coaches,
                or share one play at a time. Local folders work now; Supabase
                sync works after the play library tables are created.
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto auto auto",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <input
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="New folder name"
                  style={{
                    width: "100%",
                    background: "#090b10",
                    border: "1px solid rgba(255,255,255,.12)",
                    borderRadius: 12,
                    color: "white",
                    padding: "10px 12px",
                  }}
                />
                <button
                  style={{
                    ...buttonBase,
                    background: "#dc2626",
                    color: "white",
                  }}
                  onClick={() => createPlayFolder("private")}
                >
                  Private Folder
                </button>
                <button
                  style={{
                    ...buttonBase,
                    background: "#166534",
                    color: "white",
                  }}
                  onClick={() => createPlayFolder("team")}
                >
                  Team Folder
                </button>
                <button
                  style={{
                    ...buttonBase,
                    background: "#2a303b",
                    color: "white",
                  }}
                  onClick={loadPlayLibraryFromSupabase}
                >
                  Load Shared
                </button>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "260px 1fr",
                  gap: 12,
                  alignItems: "start",
                }}
              >
                <div style={{ display: "grid", gap: 8 }}>
                  <button
                    style={{
                      ...buttonBase,
                      background:
                        selectedLibraryFolderId === "root"
                          ? "#dc2626"
                          : "#090b10",
                      color: "white",
                      textAlign: "left",
                    }}
                    onClick={() => setSelectedLibraryFolderId("root")}
                  >
                    My Plays
                  </button>
                  {visiblePlayFolders.map((folder) => (
                    <div
                      key={folder.id}
                      style={{
                        background:
                          selectedLibraryFolderId === folder.id
                            ? "rgba(220,38,38,.22)"
                            : "#090b10",
                        border:
                          selectedLibraryFolderId === folder.id
                            ? "1px solid rgba(248,113,113,.7)"
                            : "1px solid rgba(255,255,255,.08)",
                        borderRadius: 12,
                        padding: 8,
                        display: "grid",
                        gap: 6,
                      }}
                    >
                      <input
                        value={folder.name}
                        onChange={(e) =>
                          renamePlayFolder(folder.id, e.target.value)
                        }
                        onFocus={() => setSelectedLibraryFolderId(folder.id)}
                        style={{
                          width: "100%",
                          background: "transparent",
                          border: "none",
                          color: "white",
                          fontWeight: 900,
                          outline: "none",
                        }}
                      />
                      <div style={{ color: "#9ca3af", fontSize: 11 }}>
                        {folder.shareScope === "team"
                          ? `Team folder · ${folder.teamCode ?? teamCode ?? "No code"}`
                          : folder.shareScope === "shared"
                            ? `Shared · ${folder.sharedWithEmails.join(", ")}`
                            : "Private folder"}
                      </div>
                      <button
                        style={{
                          ...buttonBase,
                          padding: "7px 8px",
                          background: "#111827",
                          color: "white",
                        }}
                        onClick={() => setSelectedLibraryFolderId(folder.id)}
                      >
                        Open
                      </button>
                    </div>
                  ))}
                </div>

                <div style={{ display: "grid", gap: 10 }}>
                  <div
                    style={{
                      background: "#090b10",
                      border: "1px solid rgba(255,255,255,.08)",
                      borderRadius: 12,
                      padding: 12,
                      display: "grid",
                      gap: 8,
                    }}
                  >
                    <div style={{ color: "white", fontWeight: 900 }}>
                      {selectedLibraryFolderId === "root"
                        ? "My Plays"
                        : (currentLibraryFolder?.name ?? "Folder")}
                    </div>
                    {selectedLibraryFolderId !== "root" &&
                      currentLibraryFolder && (
                        <>
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: "1fr auto auto auto",
                              gap: 8,
                            }}
                          >
                            <input
                              value={libraryShareEmail}
                              onChange={(e) =>
                                setLibraryShareEmail(e.target.value)
                              }
                              placeholder="coach@email.com"
                              style={{
                                width: "100%",
                                background: "#020617",
                                border: "1px solid rgba(255,255,255,.12)",
                                borderRadius: 12,
                                color: "white",
                                padding: "10px 12px",
                              }}
                            />
                            <select
                              value={librarySharePermission}
                              onChange={(e) =>
                                setLibrarySharePermission(
                                  e.target.value as FolderPermission,
                                )
                              }
                              style={{
                                background: "#020617",
                                border: "1px solid rgba(255,255,255,.12)",
                                borderRadius: 12,
                                color: "white",
                                padding: "10px 12px",
                              }}
                            >
                              <option value="viewer">Viewer</option>
                              <option value="editor">Editor</option>
                              <option value="owner">Owner</option>
                            </select>
                            <button
                              style={{
                                ...buttonBase,
                                background: "#dc2626",
                                color: "white",
                              }}
                              onClick={() =>
                                shareFolderWithEmail(currentLibraryFolder.id)
                              }
                            >
                              Share Folder
                            </button>
                            <button
                              style={{
                                ...buttonBase,
                                background: "#166534",
                                color: "white",
                              }}
                              onClick={() =>
                                makeFolderTeamShared(currentLibraryFolder.id)
                              }
                            >
                              Team Share
                            </button>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              gap: 8,
                              flexWrap: "wrap",
                            }}
                          >
                            <button
                              style={{
                                ...buttonBase,
                                background: "#2a303b",
                                color: "white",
                              }}
                              onClick={() =>
                                makeFolderPrivate(currentLibraryFolder.id)
                              }
                            >
                              Make Private
                            </button>
                            <button
                              style={{
                                ...buttonBase,
                                background: "#7f1111",
                                color: "white",
                              }}
                              onClick={() =>
                                deletePlayFolder(currentLibraryFolder.id)
                              }
                            >
                              Delete Folder
                            </button>
                            <button
                              style={{
                                ...buttonBase,
                                background: "#111827",
                                color: "white",
                              }}
                              onClick={syncPlayLibraryToSupabase}
                            >
                              Sync Library
                            </button>
                          </div>
                        </>
                      )}
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                      gap: 8,
                    }}
                  >
                    {playsInSelectedFolder.length === 0 ? (
                      <div style={{ color: "#9ca3af", fontSize: 13 }}>
                        No plays in this folder yet. Save a play and choose this
                        folder.
                      </div>
                    ) : (
                      playsInSelectedFolder.map((play) => (
                        <div
                          key={play.id}
                          style={{
                            background: "#090b10",
                            border: "1px solid rgba(255,255,255,.08)",
                            borderRadius: 12,
                            padding: 10,
                            display: "grid",
                            gap: 8,
                          }}
                        >
                          <div style={{ color: "white", fontWeight: 900 }}>
                            {play.name}
                          </div>
                          <div style={{ color: "#9ca3af", fontSize: 11 }}>
                            {play.ownerName ?? "Coach"} ·{" "}
                            {play.shareScope ?? "private"}
                          </div>
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: "1fr 1fr 1fr",
                              gap: 6,
                            }}
                          >
                            <button
                              style={{
                                ...buttonBase,
                                padding: "8px",
                                background: "#dc2626",
                                color: "white",
                              }}
                              onClick={() => loadPlay(play.id)}
                            >
                              Load
                            </button>
                            <button
                              style={{
                                ...buttonBase,
                                padding: "8px",
                                background: "#2a303b",
                                color: "white",
                              }}
                              onClick={() => sharePlayWithEmail(play.id)}
                            >
                              Share Play
                            </button>
                            <button
                              style={{
                                ...buttonBase,
                                padding: "8px",
                                background: "#7f1111",
                                color: "white",
                              }}
                              onClick={() => deletePlay(play.id)}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {showCreateConcept && (
            <div style={{ ...cardStyle, padding: 16, display: "grid", gap: 6 }}>
              <div style={{ fontSize: 18, fontWeight: 800 }}>
                Create Play Concept
              </div>
              <div style={{ color: "#9ca3af", fontSize: 13 }}>
                Draw routes on the current formation, then save the
                responsibilities by player label. Example: X always runs Go, Y
                always runs Corner, no matter where they line up.
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: 6,
                }}
              >
                <input
                  value={conceptName}
                  onChange={(e) => setConceptName(e.target.value)}
                  placeholder="Example: Y Corner Concept"
                  style={{
                    width: "100%",
                    background: "#090b10",
                    border: "1px solid rgba(255,255,255,.12)",
                    borderRadius: 12,
                    color: "white",
                    padding: "10px 12px",
                  }}
                />
                <button
                  style={{
                    ...buttonBase,
                    background: "#dc2626",
                    color: "white",
                  }}
                  onClick={saveConcept}
                >
                  Save Concept
                </button>
              </div>
            </div>
          )}

          {showManageConcepts && (
            <div style={{ ...cardStyle, padding: 16, display: "grid", gap: 6 }}>
              <div style={{ fontSize: 18, fontWeight: 800 }}>
                Manage Concepts
              </div>
              <div style={{ color: "#9ca3af", fontSize: 13 }}>
                Apply a concept to any loaded formation. The app matches
                responsibilities by player label.
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: 8,
                }}
              >
                {playConcepts.map((concept) => (
                  <div
                    key={concept.id}
                    style={{
                      background: "#090b10",
                      borderRadius: 12,
                      padding: 8,
                      display: "grid",
                      gap: 6,
                    }}
                  >
                    <input
                      value={concept.name}
                      onChange={(e) =>
                        renameConcept(concept.id, e.target.value)
                      }
                      style={{
                        width: "100%",
                        background: "#090b10",
                        border: "1px solid rgba(255,255,255,.12)",
                        borderRadius: 8,
                        color: "white",
                        padding: "8px 10px",
                      }}
                    />
                    <div style={{ color: "#9ca3af", fontSize: 12 }}>
                      {concept.assignments
                        .map(
                          (a) =>
                            `${a.playerLabel}: ${
                              a.type === "route"
                                ? a.routeType
                                : a.type.toUpperCase()
                            }`,
                        )
                        .join(" · ")}
                    </div>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 6,
                      }}
                    >
                      <button
                        style={{
                          ...buttonBase,
                          padding: "8px",
                          background: "#dc2626",
                          color: "white",
                        }}
                        onClick={() => applyConcept(concept.id)}
                      >
                        Apply
                      </button>
                      <button
                        style={{
                          ...buttonBase,
                          padding: "8px",
                          background: "#7f1111",
                          color: "white",
                        }}
                        onClick={() => deleteConcept(concept.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {showTeamSetup && (
            <div
              style={{ ...cardStyle, padding: 16, display: "grid", gap: 12 }}
            >
              <div style={{ fontSize: 18, fontWeight: 800 }}>Team Setup</div>
              <div style={{ color: "#9ca3af", fontSize: 13 }}>
                Customize team identity, field template, and team size. View
                switching is now under Coach Tools.
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                }}
              >
                <label
                  style={{
                    display: "grid",
                    gap: 6,
                    color: "#d1d5db",
                    fontSize: 13,
                  }}
                >
                  School Name
                  <input
                    value={teamBranding.schoolName}
                    onChange={(e) =>
                      setTeamBranding((current) => ({
                        ...current,
                        schoolName: e.target.value.toUpperCase(),
                      }))
                    }
                    style={{
                      background: "#090b10",
                      border: "1px solid rgba(255,255,255,.12)",
                      borderRadius: 12,
                      color: "white",
                      padding: "10px 12px",
                    }}
                  />
                </label>
                <label
                  style={{
                    display: "grid",
                    gap: 6,
                    color: "#d1d5db",
                    fontSize: 13,
                  }}
                >
                  Mascot / End Zone Text
                  <input
                    value={teamBranding.mascot}
                    onChange={(e) =>
                      setTeamBranding((current) => ({
                        ...current,
                        mascot: e.target.value.toUpperCase(),
                      }))
                    }
                    style={{
                      background: "#090b10",
                      border: "1px solid rgba(255,255,255,.12)",
                      borderRadius: 12,
                      color: "white",
                      padding: "10px 12px",
                    }}
                  />
                </label>
                <label
                  style={{
                    display: "grid",
                    gap: 6,
                    color: "#d1d5db",
                    fontSize: 13,
                  }}
                >
                  Primary / End Zone Color
                  <input
                    type="color"
                    value={teamBranding.primaryColor}
                    onChange={(e) =>
                      setTeamBranding((current) => ({
                        ...current,
                        primaryColor: e.target.value,
                      }))
                    }
                    style={{
                      width: "100%",
                      height: 42,
                      background: "#090b10",
                      border: "1px solid rgba(255,255,255,.12)",
                      borderRadius: 12,
                    }}
                  />
                </label>
                <label
                  style={{
                    display: "grid",
                    gap: 6,
                    color: "#d1d5db",
                    fontSize: 13,
                  }}
                >
                  Field Color
                  <input
                    type="color"
                    value={teamBranding.secondaryColor}
                    onChange={(e) =>
                      setTeamBranding((current) => ({
                        ...current,
                        secondaryColor: e.target.value,
                      }))
                    }
                    style={{
                      width: "100%",
                      height: 42,
                      background: "#090b10",
                      border: "1px solid rgba(255,255,255,.12)",
                      borderRadius: 12,
                    }}
                  />
                </label>
                <label
                  style={{
                    display: "grid",
                    gap: 6,
                    color: "#d1d5db",
                    fontSize: 13,
                  }}
                >
                  End Zone Text Color
                  <input
                    type="color"
                    value={teamBranding.endzoneTextColor}
                    onChange={(e) =>
                      setTeamBranding((current) => ({
                        ...current,
                        endzoneTextColor: e.target.value,
                      }))
                    }
                    style={{
                      width: "100%",
                      height: 42,
                      background: "#090b10",
                      border: "1px solid rgba(255,255,255,.12)",
                      borderRadius: 12,
                    }}
                  />
                </label>
                <label
                  style={{
                    display: "grid",
                    gap: 6,
                    color: "#d1d5db",
                    fontSize: 13,
                  }}
                >
                  Field Template
                  <select
                    value={fieldTemplate}
                    onChange={(e) =>
                      setFieldTemplate(e.target.value as FieldTemplate)
                    }
                    style={{
                      background: "#090b10",
                      border: "1px solid rgba(255,255,255,.12)",
                      borderRadius: 12,
                      color: "white",
                      padding: "10px 12px",
                      height: 42,
                    }}
                  >
                    {Object.entries(FIELD_HASH_PRESETS).map(([key, preset]) => (
                      <option key={key} value={key}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label
                  style={{
                    display: "grid",
                    gap: 6,
                    color: "#d1d5db",
                    fontSize: 13,
                  }}
                >
                  Team Size
                  <select
                    value={footballTeamSize}
                    onChange={(e) =>
                      applyFootballTeamSize(e.target.value as FootballTeamSize)
                    }
                    style={{
                      background: "#090b10",
                      border: "1px solid rgba(255,255,255,.12)",
                      borderRadius: 12,
                      color: "white",
                      padding: "10px 12px",
                      height: 42,
                    }}
                  >
                    {Object.entries(FOOTBALL_TEAM_SIZE_OPTIONS).map(
                      ([key, option]) => (
                        <option key={key} value={key}>
                          {option.label}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <div
                  style={{
                    gridColumn: "1 / -1",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 14,
                    background: "rgba(255,255,255,.06)",
                    border: "1px solid rgba(255,255,255,.08)",
                    borderRadius: 12,
                    padding: "12px 16px",
                  }}
                >
                  <div>
                    <div style={{ color: "white", fontWeight: 900 }}>
                      Black & White Mode
                    </div>
                    <div
                      style={{
                        color: "#9ca3af",
                        fontSize: 12,
                        lineHeight: 1.45,
                      }}
                    >
                      White field, black lines/numbers, and black/white default
                      icons. Player color choices still override the defaults.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFieldBlackWhiteMode((current) => !current)
                    }
                    style={{
                      ...buttonBase,
                      background: fieldBlackWhiteMode ? "#16a34a" : "#090b10",
                      color: "white",
                      minWidth: 90,
                    }}
                  >
                    {fieldBlackWhiteMode ? "ON" : "OFF"}
                  </button>
                </div>
                <div
                  style={{
                    gridColumn: "1 / -1",
                    background: "rgba(255,255,255,.06)",
                    border: "1px solid rgba(255,255,255,.08)",
                    borderRadius: 12,
                    padding: "10px 12px",
                    color: "#d1d5db",
                    fontSize: 13,
                    lineHeight: 1.45,
                  }}
                >
                  Current field mode:{" "}
                  <strong style={{ color: "white" }}>
                    {fieldBlackWhiteMode ? "Black & White" : "Team Colors"}
                  </strong>{" "}
                  —{" "}
                  {fieldBlackWhiteMode
                    ? "White field with black lines, numbers, end zone text, and black/white default icons."
                    : activeFieldHash.description}
                  <br />
                  Current field:{" "}
                  <strong style={{ color: "white" }}>
                    {activeFieldHash.label}
                  </strong>{" "}
                  — {activeFieldHash.description}
                </div>
                <div
                  style={{
                    gridColumn: "1 / -1",
                    background: "rgba(220,38,38,.10)",
                    border: "1px solid rgba(248,113,113,.20)",
                    borderRadius: 12,
                    padding: "10px 12px",
                    color: "#d1d5db",
                    fontSize: 13,
                    lineHeight: 1.45,
                  }}
                >
                  Current team size:{" "}
                  <strong style={{ color: "white" }}>
                    {FOOTBALL_TEAM_SIZE_OPTIONS[footballTeamSize].label}
                  </strong>{" "}
                  — {FOOTBALL_TEAM_SIZE_OPTIONS[footballTeamSize].description}
                </div>
              </div>
              <button
                onClick={resetTeamBranding}
                style={{
                  ...buttonBase,
                  background: "#090b10",
                  color: "white",
                  width: "fit-content",
                }}
              >
                Reset to CoachBoard Default
              </button>
            </div>
          )}

          {showGamePlan && (
            <div
              style={{ ...cardStyle, padding: 16, display: "grid", gap: 12 }}
            >
              <div style={{ fontSize: 18, fontWeight: 800 }}>
                Game Plan Mode
              </div>
              <div style={{ color: "#9ca3af", fontSize: 13 }}>
                Build a call sheet/script from saved plays, then load them in
                order.
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: 6,
                }}
              >
                <input
                  value={gamePlanName}
                  onChange={(e) => setGamePlanName(e.target.value)}
                  placeholder="Example: Friday Night Script"
                  style={{
                    width: "100%",
                    background: "#090b10",
                    border: "1px solid rgba(255,255,255,.12)",
                    borderRadius: 12,
                    color: "white",
                    padding: "10px 12px",
                  }}
                />
                <button
                  style={{
                    ...buttonBase,
                    background: "#dc2626",
                    color: "white",
                  }}
                  onClick={createGamePlan}
                >
                  Create
                </button>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "220px 1fr",
                  gap: 12,
                }}
              >
                <div style={{ display: "grid", gap: 8, alignContent: "start" }}>
                  {gamePlans.map((plan) => (
                    <button
                      key={plan.id}
                      style={{
                        ...buttonBase,
                        background:
                          selectedGamePlanId === plan.id
                            ? "#dc2626"
                            : "#090b10",
                        color: "white",
                        textAlign: "left",
                      }}
                      onClick={() => {
                        setSelectedGamePlanId(plan.id);
                        setCurrentGamePlanIndex(0);
                      }}
                    >
                      📋 {plan.name}
                    </button>
                  ))}
                </div>

                <div
                  style={{
                    background: "#090b10",
                    borderRadius: 16,
                    padding: 12,
                    display: "grid",
                    gap: 6,
                  }}
                >
                  {(() => {
                    const selectedPlan = gamePlans.find(
                      (plan) => plan.id === selectedGamePlanId,
                    );
                    if (!selectedPlan)
                      return (
                        <div style={{ color: "#9ca3af" }}>
                          Select or create a game plan.
                        </div>
                      );
                    const currentPlay = savedPlays.find(
                      (play) =>
                        play.id === selectedPlan.playIds[currentGamePlanIndex],
                    );

                    return (
                      <>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "1fr auto",
                            gap: 8,
                          }}
                        >
                          <input
                            value={selectedPlan.name}
                            onChange={(e) =>
                              renameGamePlan(selectedPlan.id, e.target.value)
                            }
                            style={{
                              width: "100%",
                              background: "#090b10",
                              border: "1px solid rgba(255,255,255,.12)",
                              borderRadius: 10,
                              color: "white",
                              padding: "8px 10px",
                              fontWeight: 800,
                            }}
                          />
                          <button
                            style={{
                              ...buttonBase,
                              background: "#7f1111",
                              color: "white",
                              padding: "8px 10px",
                            }}
                            onClick={() => deleteGamePlan(selectedPlan.id)}
                          >
                            Delete
                          </button>
                        </div>

                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "auto 1fr auto",
                            gap: 8,
                            alignItems: "center",
                            background: "#090b10",
                            borderRadius: 14,
                            padding: "5px 8px",
                          }}
                        >
                          <button
                            style={{
                              ...buttonBase,
                              background: "#1f242e",
                              color: "white",
                            }}
                            onClick={previousGamePlanPlay}
                          >
                            ◀
                          </button>
                          <div style={{ textAlign: "center", fontWeight: 800 }}>
                            {currentPlay
                              ? `${currentGamePlanIndex + 1}. ${
                                  currentPlay.name
                                }`
                              : "No play loaded"}
                          </div>
                          <button
                            style={{
                              ...buttonBase,
                              background: "#1f242e",
                              color: "white",
                            }}
                            onClick={nextGamePlanPlay}
                          >
                            ▶
                          </button>
                        </div>

                        <div
                          style={{
                            fontSize: 12,
                            color: "#9ca3af",
                            fontWeight: 800,
                          }}
                        >
                          ADD SAVED PLAYS
                        </div>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(3, 1fr)",
                            gap: 6,
                          }}
                        >
                          {savedPlays.map((play) => {
                            const added = selectedPlan.playIds.includes(
                              play.id,
                            );
                            return (
                              <button
                                key={play.id}
                                style={{
                                  ...buttonBase,
                                  background: added ? "#dc2626" : "#1f242e",
                                  color: "white",
                                  textAlign: "left",
                                  padding: "8px",
                                }}
                                onClick={() =>
                                  togglePlayInGamePlan(selectedPlan.id, play.id)
                                }
                              >
                                {added ? "✓ " : "+ "}
                                {play.name}
                              </button>
                            );
                          })}
                        </div>

                        <div
                          style={{
                            fontSize: 12,
                            color: "#9ca3af",
                            fontWeight: 800,
                          }}
                        >
                          SCRIPT ORDER
                        </div>
                        <div style={{ display: "grid", gap: 6 }}>
                          {selectedPlan.playIds.map((playId, index) => {
                            const play = savedPlays.find(
                              (item) => item.id === playId,
                            );
                            if (!play) return null;
                            return (
                              <div
                                key={playId}
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: "1fr auto auto auto",
                                  gap: 6,
                                  alignItems: "center",
                                  background:
                                    currentGamePlanIndex === index
                                      ? "#0f172a"
                                      : "#090b10",
                                  borderRadius: 10,
                                  padding: 6,
                                }}
                              >
                                <button
                                  style={{
                                    ...buttonBase,
                                    background:
                                      currentGamePlanIndex === index
                                        ? "#dc2626"
                                        : "#090b10",
                                    color: "white",
                                    textAlign: "left",
                                  }}
                                  onClick={() => loadGamePlanPlay(index)}
                                >
                                  {index + 1}. {play.name}
                                </button>
                                <button
                                  style={{
                                    ...buttonBase,
                                    background: "#1f242e",
                                    color: "white",
                                    padding: "8px",
                                  }}
                                  onClick={() =>
                                    moveGamePlanPlay(
                                      selectedPlan.id,
                                      playId,
                                      "up",
                                    )
                                  }
                                >
                                  ↑
                                </button>
                                <button
                                  style={{
                                    ...buttonBase,
                                    background: "#1f242e",
                                    color: "white",
                                    padding: "8px",
                                  }}
                                  onClick={() =>
                                    moveGamePlanPlay(
                                      selectedPlan.id,
                                      playId,
                                      "down",
                                    )
                                  }
                                >
                                  ↓
                                </button>
                                <button
                                  style={{
                                    ...buttonBase,
                                    background: "#7f1111",
                                    color: "white",
                                    padding: "8px",
                                  }}
                                  onClick={() =>
                                    togglePlayInGamePlan(
                                      selectedPlan.id,
                                      playId,
                                    )
                                  }
                                >
                                  Remove
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {showPlaybooks && (
            <div
              style={{ ...cardStyle, padding: 16, display: "grid", gap: 12 }}
            >
              <div>
                <div style={{ fontSize: 20, fontWeight: 900 }}>
                  Offensive Playbooks
                </div>
                <div style={{ color: "#9ca3af", fontSize: 13, marginTop: 3 }}>
                  Build each playbook by formation. Open a formation, start with a
                  clean alignment, draw the play, and save it directly underneath
                  that formation.
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: 6,
                }}
              >
                <input
                  value={playbookName}
                  onChange={(e) => setPlaybookName(e.target.value)}
                  placeholder="Example: 2026 Varsity Offense"
                  style={{
                    width: "100%",
                    background: "#090b10",
                    border: "1px solid rgba(255,255,255,.12)",
                    borderRadius: 12,
                    color: "white",
                    padding: "10px 12px",
                  }}
                />
                <button
                  style={{
                    ...buttonBase,
                    background: "#dc2626",
                    color: "white",
                  }}
                  onClick={createPlaybook}
                >
                  Create Playbook
                </button>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr)",
                  gap: 12,
                  width: "100%",
                }}
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(170px, 1fr))",
                    gap: 8,
                    alignItems: "stretch",
                    width: "100%",
                  }}
                >
                  {playbooks.length === 0 && (
                    <div
                      style={{
                        color: "#9ca3af",
                        fontSize: 13,
                        padding: "10px 4px",
                      }}
                    >
                      Create your first offensive playbook.
                    </div>
                  )}

                  {playbooks.map((book) => (
                    <button
                      key={book.id}
                      style={{
                        ...buttonBase,
                        background:
                          selectedPlaybookId === book.id
                            ? "linear-gradient(180deg, #ef4444 0%, #b91c1c 100%)"
                            : "linear-gradient(180deg, #1f2937 0%, #090b10 100%)",
                        color: "white",
                        textAlign: "center",
                        padding: "10px 12px",
                        minHeight: 46,
                        border: selectedPlaybookId === book.id
                          ? "1px solid rgba(248,113,113,.8)"
                          : "1px solid rgba(255,255,255,.08)",
                        boxShadow: selectedPlaybookId === book.id
                          ? "0 8px 20px rgba(220,38,38,.18)"
                          : "0 6px 16px rgba(0,0,0,.16)",
                      }}
                      onClick={() => setSelectedPlaybookId(book.id)}
                    >
                      📘 {book.name}
                    </button>
                  ))}
                </div>

                <div
                  style={{
                    background: "#090b10",
                    borderRadius: 16,
                    padding: 12,
                    display: "grid",
                    gap: 12,
                    minWidth: 0,
                  }}
                >
                  {!selectedPlaybook ? (
                    <div style={{ color: "#9ca3af" }}>
                      Select or create a playbook.
                    </div>
                  ) : (
                    <>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr auto",
                          gap: 8,
                          alignItems: "center",
                        }}
                      >
                        <input
                          value={selectedPlaybook.name}
                          onChange={(e) =>
                            renamePlaybook(selectedPlaybook.id, e.target.value)
                          }
                          style={{
                            width: "100%",
                            background: "#111827",
                            border: "1px solid rgba(255,255,255,.12)",
                            borderRadius: 10,
                            color: "white",
                            padding: "9px 10px",
                            fontWeight: 900,
                            fontSize: 16,
                          }}
                        />
                        <button
                          style={{
                            ...buttonBase,
                            background: "#7f1111",
                            color: "white",
                            padding: "9px 11px",
                          }}
                          onClick={() => deletePlaybook(selectedPlaybook.id)}
                        >
                          Delete
                        </button>
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gap: 6,
                          padding: 10,
                          borderRadius: 12,
                          background: "#111827",
                          border: "1px solid rgba(255,255,255,.08)",
                        }}
                      >
                        <div
                          style={{
                            color: "#f87171",
                            fontWeight: 900,
                            fontSize: 11,
                            letterSpacing: ".08em",
                          }}
                        >
                          1. ADD FORMATIONS
                        </div>
                        <div
                          style={{
                            color: "#9ca3af",
                            fontSize: 12,
                          }}
                        >
                          Choose the formations you want included in this playbook.
                        </div>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns:
                              "repeat(auto-fit, minmax(155px, 1fr))",
                            gap: 8,
                            width: "100%",
                          }}
                        >
                          {sortedOffensePresets.map((formation) => {
                            const added =
                              selectedPlaybook.formationIds.includes(formation.id);

                            return (
                              <button
                                key={formation.id}
                                style={{
                                  ...buttonBase,
                                  width: "100%",
                                  minWidth: 0,
                                  height: 46,
                                  padding: "8px 10px",
                                  background: added
                                    ? "linear-gradient(180deg, #ef4444 0%, #dc2626 100%)"
                                    : "linear-gradient(180deg, #252c37 0%, #1b2029 100%)",
                                  color: "white",
                                  textAlign: "left",
                                  fontSize:
                                    formation.name.length > 20
                                      ? 11
                                      : formation.name.length > 14
                                        ? 12
                                        : 13,
                                  lineHeight: 1.05,
                                  fontWeight: 900,
                                  overflow: "hidden",
                                  border: added
                                    ? "1px solid rgba(248,113,113,.72)"
                                    : "1px solid rgba(255,255,255,.08)",
                                  boxShadow: added
                                    ? "0 6px 16px rgba(220,38,38,.16)"
                                    : "inset 0 1px 0 rgba(255,255,255,.03)",
                                }}
                                onClick={() =>
                                  toggleFormationInPlaybook(
                                    selectedPlaybook.id,
                                    formation.id,
                                  )
                                }
                              >
                                {added ? "✓ " : "+ "}
                                {formation.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div
                        style={{
                          color: "#f87171",
                          fontWeight: 900,
                          fontSize: 11,
                          letterSpacing: ".08em",
                        }}
                      >
                        2. BUILD PLAYS BY FORMATION
                      </div>

                      {selectedPlaybook.formationIds.length === 0 ? (
                        <div
                          style={{
                            padding: 16,
                            borderRadius: 12,
                            background: "#111827",
                            color: "#9ca3af",
                            textAlign: "center",
                          }}
                        >
                          Add at least one formation above. It will appear here with
                          a <strong style={{ color: "white" }}>+ New Play</strong>{" "}
                          button.
                        </div>
                      ) : (
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                            gap: 10,
                            alignItems: "start",
                            width: "100%",
                          }}
                        >
                          {selectedPlaybook.formationIds.map((formationId) => {
                            const formation = customOffensePresets.find(
                              (preset) => preset.id === formationId,
                            );
                            if (!formation) return null;

                            const formationPlays = savedPlays.filter(
                              (play) =>
                                play.formationId === formationId &&
                                play.playbookId === selectedPlaybook.id,
                            );

                            return (
                              <div
                                key={formationId}
                                style={{
                                  borderRadius: 14,
                                  background:
                                    "linear-gradient(180deg, rgba(17,24,39,.98) 0%, rgba(9,11,16,.98) 100%)",
                                  border: "1px solid rgba(255,255,255,.09)",
                                  overflow: "hidden",
                                  minWidth: 0,
                                  boxShadow:
                                    "0 10px 24px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.03)",
                                }}
                              >
                                <div
                                  style={{
                                    display: "grid",
                                    gridTemplateColumns: "minmax(0, 1fr) auto",
                                    gap: 5,
                                    alignItems: "center",
                                    padding: "7px 8px",
                                    background: "rgba(255,255,255,.025)",
                                    borderBottom:
                                      "1px solid rgba(255,255,255,.06)",
                                  }}
                                >
                                  <button
                                    style={{
                                      ...buttonBase,
                                      background: "transparent",
                                      color: "white",
                                      textAlign: "left",
                                      padding: "7px 4px",
                                      fontSize:
                                        formation.name.length > 22
                                          ? 10.5
                                          : formation.name.length > 16
                                            ? 11.5
                                            : formation.name.length > 11
                                              ? 12.5
                                              : 14,
                                      lineHeight: 1.08,
                                      fontWeight: 900,
                                    }}
                                    onClick={() => {
                                      loadCustomOffensePreset(formationId);
                                      setActivePlaybookBuildId(
                                        selectedPlaybook.id,
                                      );
                                      setShowPlaybooks(false);
                                    }}
                                  >
                                    🏈 {formation.name}
                                  </button>

                                  <button
                                    style={{
                                      ...buttonBase,
                                      background: "#dc2626",
                                      color: "white",
                                      padding: "7px 8px",
                                      fontSize: 10.5,
                                      whiteSpace: "nowrap",
                                    }}
                                    onClick={() =>
                                      startNewPlayFromFormation(
                                        selectedPlaybook.id,
                                        formationId,
                                      )
                                    }
                                  >
                                    + New Play
                                  </button>
                                </div>

                                <div
                                  style={{
                                    display: "grid",
                                    gap: 8,
                                    padding: 8,
                                  }}
                                >
                                  {playConcepts.length > 0 && (
                                    <select
                                      defaultValue=""
                                      onChange={(e) => {
                                        const conceptId = e.target.value;
                                        if (!conceptId) return;
                                        applyConceptFromPlaybook(
                                          selectedPlaybook.id,
                                          formationId,
                                          conceptId,
                                        );
                                        e.currentTarget.value = "";
                                      }}
                                      style={{
                                        width: "100%",
                                        height: 36,
                                        background: "#1f2937",
                                        color: "white",
                                        border:
                                          "1px solid rgba(255,255,255,.10)",
                                        borderRadius: 9,
                                        padding: "0 9px",
                                        fontWeight: 800,
                                      }}
                                      title="Apply a saved concept to this formation"
                                    >
                                      <option value="">Apply Concept...</option>
                                      {playConcepts.map((concept) => (
                                        <option
                                          key={concept.id}
                                          value={concept.id}
                                        >
                                          {concept.name}
                                        </option>
                                      ))}
                                    </select>
                                  )}

                                  {formationPlays.length === 0 ? (
                                    <div
                                      style={{
                                        color: "#9ca3af",
                                        fontSize: 10.5,
                                        lineHeight: 1.3,
                                        padding: "2px 1px",
                                      }}
                                    >
                                      No plays yet. Click + New Play to load a
                                      clean {formation.name} alignment.
                                    </div>
                                  ) : (
                                    formationPlays.map((play) => (
                                      <div
                                        key={play.id}
                                        style={{
                                          display: "grid",
                                          gridTemplateColumns: "1fr auto",
                                          gap: 6,
                                          alignItems: "center",
                                          padding: "6px 8px",
                                          borderRadius: 10,
                                          background: "#090b10",
                                          border:
                                            "1px solid rgba(255,255,255,.06)",
                                        }}
                                      >
                                        <button
                                          style={{
                                            ...buttonBase,
                                            background: "transparent",
                                            color: "white",
                                            textAlign: "left",
                                            padding: "6px 4px",
                                            fontWeight: 800,
                                          }}
                                          onClick={() =>
                                            openPlaybookPlay(
                                              selectedPlaybook.id,
                                              play.id,
                                            )
                                          }
                                        >
                                          ↳ {play.name}
                                        </button>
                                        <button
                                          style={{
                                            ...buttonBase,
                                            background: "#1f2937",
                                            color: "white",
                                            padding: "7px 9px",
                                            fontSize: 11,
                                          }}
                                          onClick={() =>
                                            openPlaybookPlay(
                                              selectedPlaybook.id,
                                              play.id,
                                            )
                                          }
                                        >
                                          Open
                                        </button>
                                      </div>
                                    ))
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {!fieldFullscreen && (
          <div
            className="coachboard-player-column"
            style={{
              ...cardStyle,
              padding: 18,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            {playerPanelContent}
          </div>
        )}
      </div>
    </div>
  );
}

export default CoachBoardWebApp;
