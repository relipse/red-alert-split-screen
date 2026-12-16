// A match between several screens that starts by itself: who plays, where and how was settled outside (the page's own lobby), and comes in
// KINSMAN_NET, the same words for everybody. The original lobby is not shown. Part of a changed version of Vanilla Conquer, made by
// Kinsman Software; see CHANGES.md. Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or (at your option) any
// later version, with the additional terms in License.txt.
//
// KINSMAN_NET=<map file>,<credits>,<bases>,<ore grows>,<crates>,<tech 1-10>,<units>,<computer players>,<seed>,<speed 0-7>,<computer's
//   level 0-2>,<all people on one side 0|1>;<seat>,<country>,<colour>,<name>;<seat>,...
#include "function.h"
#include "common/kinsman_tv.h"
#include <string>
#include <vector>

static bool Together = false;
static bool Tfn = false; // TFN mode, chosen before the match (KINSMAN_NET's 13th): Kinsman's own changes to the game are on
static bool Played = false;

static std::vector<std::string> Split(const std::string& s, char by, size_t most)
{
    std::vector<std::string> r;
    size_t at = 0, to;
    while (r.size() + 1 < most && (to = s.find(by, at)) != std::string::npos) {
        r.push_back(s.substr(at, to - at));
        at = to + 1;
    }
    r.push_back(s.substr(at));
    return r;
}

static const char* Spec()
{
    const char* s = getenv("KINSMAN_NET");
    return s && *s ? s : nullptr;
}

// Is there a match to start (once; afterwards the program ends and the page's lobby is back)?
bool Kin_Net_Wanted()
{
    return Spec() != nullptr;
}
bool Kin_Net_Over()
{
    return Played;
}

static int Num(const std::string& s, int lo, int hi)
{
    const int n = atoi(s.c_str());
    return n < lo ? lo : n > hi ? hi : n;
}

// ---- When the copies drift apart ("Games are out of sync!"): instead of that box, the page is told ("net drift"). It asks one copy for
// its game ("R 1": SAVEGAME.NET, the original's own save of a network game) and every copy for its own view ("R 0", KINVIEW.TXT), then
// starts every copy again with KINSMAN_LOAD=1 and that one save: the original's loading of a saved network game. Nothing in the
// game's rules changes; each copy only takes back what is its own (its side, its view, what it has seen).
static bool Drifted = false;
static int SaveAsked = -1;
void Kin_Net_Drifted()
{
    if (!Drifted) {
        Drifted = true;
        Kin_Say("net drift");
    }
}
void Kin_Net_Save_Asked(int all)
{
    SaveAsked = all ? 1 : 0;
}
// ---- TFN mode only: the computer plays one's side for a while ("A 1"), and gives it back ("A 0"). Like the original, when a player
// leaves the match: the side becomes the computer's (as clever as it gets), only for a while. An order to all copies, so all agree.
static int AutoAsked = -1;
static bool AutoOn[HOUSE_COUNT];
static int AutoIQ[HOUSE_COUNT];
void Kin_Auto_Asked(int on)
{
    AutoAsked = on ? 1 : 0;
}
bool Kin_Auto_On(HouseClass* house)
{
    return house && Tfn && AutoOn[house->Class->House];
}
void Kin_Auto(HouseClass* house, bool on)
{
    if (!house || !Tfn || !Spec() || house->IsDefeated) {
        return;
    }
    const int h = house->Class->House;
    if (on && house->IsHuman && !AutoOn[h]) {
        AutoOn[h] = true;
        AutoIQ[h] = house->IQ;
        house->IsHuman = false;
        house->IQ = Rule.MaxIQ;
        house->IsStarted = true;
    } else if (!on && AutoOn[h]) {
        AutoOn[h] = false;
        house->IsHuman = true;
        house->IQ = AutoIQ[h];
    } else {
        return;
    }
    if (house == PlayerPtr) {
        Kin_Say(on ? "auto on" : "auto off");
    }
}

// Main_Loop, between two frames
void Kin_Net_Tick()
{
    if (AutoAsked >= 0) {
        if (Tfn && Spec() && Session.Type == GAME_IPX && PlayerPtr && !PlayerPtr->IsDefeated) {
            OutList.Add(EventClass(EventClass::KIN_AUTO, AutoAsked));
        }
        AutoAsked = -1;
    }
    if (SaveAsked < 0) {
        return;
    }
    const bool all = SaveAsked == 1;
    SaveAsked = -1;
    if (!Spec() || Session.Type != GAME_IPX || !PlayerPtr) {
        Kin_Say("net nosave");
        return;
    }
    char t[32];
    snprintf(t, sizeof(t), "%ld\n", (long)Map.TacticalCoord);
    CCFileClass view("KINVIEW.TXT");
    view.Write(t, (long)strlen(t));
    view.Close();
    if (all) {
        Kin_Say(Save_Game(-1, (char*)"Kinsman") ? "net saved" : "net nosave");
    } else {
        Kin_Say("net viewed");
    }
}

// After a load: the save is one copy's, so this copy takes its own side again (by name and color, as the original's
// Reconcile_Players matched names), and with it its own sidebar, fog and view; the game itself is the same for all.
static bool Mine()
{
    HouseClass* mine = nullptr;
    for (int pass = 0; pass < 2 && !mine; pass++) {
        for (int h = HOUSE_MULTI1; h < HOUSE_MULTI1 + MAX_PLAYERS; h++) {
            HouseClass* hp = HouseClass::As_Pointer((HousesType)h);
            if (hp && !stricmp(hp->IniName, Session.Handle) && (pass == 1 || hp->RemapColor == (PlayerColorType)Session.ColorIdx)) {
                mine = hp;
                break;
            }
        }
    }
    if (!mine) {
        return false;
    }
    for (int i = 0; i < Session.Players.Count(); i++) {
        for (int h = HOUSE_MULTI1; h < HOUSE_MULTI1 + MAX_PLAYERS; h++) {
            HouseClass* hp = HouseClass::As_Pointer((HousesType)h);
            if (hp && !stricmp(hp->IniName, Session.Players[i]->Name)) {
                Session.Players[i]->Player.ID = (HousesType)h;
                if (!hp->IsHuman && Tfn && !hp->IsDefeated) { // (the computer was playing this person's side: it goes on doing so)
                    AutoOn[h] = true;
                    AutoIQ[h] = hp->Control.IQ;
                }
            }
        }
    }
    PlayerPtr = mine;
    if (AutoOn[mine->Class->House]) {
        Kin_Say("auto on");
    }
    for (int h = HOUSE_FIRST; h < HOUSE_COUNT; h++) {
        HouseClass* hp = HouseClass::As_Pointer((HousesType)h);
        if (hp) {
            hp->IsPlayerControl = hp == PlayerPtr; // (as at the start of a match: only one's own side takes orders here)
        }
    }
    CurrentObject.Set_Active_Context(PlayerPtr->Class->House); // (the selection is kept for each side; this copy's is its own)
    Unselect_All();
    CurrentObject.Clear();
    // what this side has seen (the save keeps it for every side)
    for (CELL c = 0; c < MAP_CELL_TOTAL; c++) {
        CellClass& cell = Map[c];
        cell.IsMapped = cell.Is_Mapped(mine->Class->House);
        cell.IsVisible = cell.Is_Visible(mine->Class->House);
    }
    for (int i = 0; i < Logic.Count(); i++) {
        ObjectClass* o = Logic[i];
        if (o) {
            o->IsSelected = false;
            o->IsSelectedMask = 0;
        }
        TechnoClass* t = o && o->Is_Techno() ? (TechnoClass*)o : nullptr;
        if (t) {
            t->IsOwnedByPlayer = t->House == PlayerPtr;
            t->IsDiscoveredByPlayer = t->Is_Discovered_By_Player(PlayerPtr);
        }
    }
    // the sidebar: what this side may build, and what its factories are making
    Map.Column[0].Init_Clear();
    Map.Column[1].Init_Clear();
    for (int i = 0; i < Buildings.Count(); i++) {
        Buildings.Ptr(i)->Update_Buildables();
    }
    for (int s = SPC_FIRST; s < SPC_COUNT; s++) {
        if (PlayerPtr->SuperWeapon[s].Is_Present()) {
            Map.Add(RTTI_SPECIAL, s);
        }
    }
    const RTTIType kinds[] = {RTTI_BUILDINGTYPE, RTTI_UNITTYPE, RTTI_INFANTRYTYPE, RTTI_VESSELTYPE, RTTI_AIRCRAFTTYPE};
    for (RTTIType k : kinds) {
        FactoryClass* f = PlayerPtr->Fetch_Factory(k);
        TechnoClass* o = f ? f->Get_Object() : nullptr;
        if (o) {
            Map.Factory_Link(f->ID, k, ((TechnoTypeClass const&)o->Class_Of()).ID);
        }
    }
    // the view where this copy had it
    CCFileClass view("KINVIEW.TXT");
    char t[32] = {0};
    long at = 0;
    if (view.Is_Available() && view.Read(t, sizeof(t) - 1) > 0) {
        at = atol(t);
    }
    view.Close();
    if (at) {
        Map.Set_Tactical_Position((COORDINATE)at);
    } else if (PlayerPtr->Center) {
        Map.Center_Map(PlayerPtr->Center);
    }
    Map.Flag_To_Redraw(true);
    return true;
}

bool Kin_Net_Load()
{
    if (!Load_Game(-1)) {
        return false;
    }
    Session.LoadGame = true; // (the original's own load of a network game: the clocks and queues start from the save's frame)
    if (!Mine()) {
        return false;
    }
    Frame++;
    return true;
}

// Instead of Remote_Connect().
bool Kin_Net_Connect()
{
#ifdef NETWORKING
    Played = true;
    const int me = getenv("KINSMAN_SEAT") ? atoi(getenv("KINSMAN_SEAT")) : 0;
    const std::vector<std::string> all = Split(Spec(), ';', 99), o = Split(all[0], ',', 99);
    // (one person alone: against the computer's armies)
    if (o.size() < 12 || all.size() < 2 || all.size() > 9 || (all.size() == 2 && atoi(o[7].c_str()) < 1)) {
        return false;
    }
    int map = -1;
    for (int i = 0; i < Session.Scenarios.Count(); i++) {
        if (!stricmp(Session.Scenarios[i]->Get_Filename(), o[0].c_str())) {
            map = i;
        }
    }
    if (map < 0) {
        Kin_Say("net nomap");
        return false;
    }

    while (Session.Players.Count() > 0) {
        delete Session.Players[0];
        Session.Players.Delete(0);
    }
    // oneself first, then the others
    for (int pass = 0; pass < 2; pass++) {
        for (size_t i = 1; i < all.size(); i++) {
            const std::vector<std::string> p = Split(all[i], ',', 4);
            const int seat = p.size() == 4 ? Num(p[0], 1, 8) : 0;
            if (seat == 0 || (seat == me) != (pass == 0)) {
                continue;
            }
            NodeNameType* who = new NodeNameType;
            memset((void*)who, 0, sizeof(*who));
            strncpy(who->Name, p[3].c_str(), MPLAYER_NAME_MAX - 1);
            NetNumType net = {0, 0, 0, 0};
            NetNodeType node = {10, 77, 0, (unsigned char)seat, 0, 0};
            who->Address.Set_Address(net, node);
            who->Player.House = (HousesType)Num(p[1], HOUSE_SPAIN, HOUSE_TURKEY);
            who->Player.Color = (PlayerColorType)Num(p[2], 0, 7);
            who->Player.ProcessTime = -1;
            Session.Players.Add(who);
            if (pass == 0) {
                strcpy(Session.Handle, who->Name);
                Session.House = who->Player.House;
                Session.ColorIdx = Session.PrefColor = who->Player.Color;
            }
        }
        if (Session.Players.Count() != (pass == 0 ? 1 : (int)all.size() - 1)) {
            return false;
        }
    }

    Session.Options.ScenarioIndex = map;
    Session.Options.Credits = Num(o[1], 0, 20000);
    Session.Options.Bases = Num(o[2], 0, 1);
    Session.Options.Tiberium = Num(o[3], 0, 1);
    Session.Options.Goodies = Num(o[4], 0, 1);
    BuildLevel = Num(o[5], 1, MPLAYER_BUILD_LEVEL_MAX);
    Session.Options.UnitCount = Num(o[6], 0, 50);
    Session.Options.AIPlayers = Num(o[7], 0, max(0, Rule.MaxPlayers - Session.Players.Count()));
    Seed = atoi(o[8].c_str());
    Options.GameSpeed = Num(o[9], 0, 7);
    Scen.Difficulty = DIFF_NORMAL;
    Scen.CDifficulty = (DiffType)(2 - Num(o[10], 0, 2)); // (the computer's own handicap: an easy computer plays with a hard one)
    Together = Num(o[11], 0, 1) != 0;
    Tfn = o.size() > 12 && Num(o[12], 0, 1) != 0;
    Special.IsCaptureTheFlag = false;
    Special.IsTGrowth = Rule.IsTGrowth = Session.Options.Tiberium;
    Special.IsTSpread = Rule.IsTSpread = Session.Options.Tiberium;
    Special.IsShadowGrow = false;
#ifdef FIXIT_VERSION_3
    bAftermathMultiplayer = false;
    Session.ScenarioIsOfficial = Session.Scenarios[map]->Get_Official();
#endif

    Session.NumPlayers = Session.Players.Count();
    Scen.Scenario = map;
    strcpy(Scen.ScenarioName, Session.Scenarios[map]->Get_Filename());
    strcpy(Session.GameName, "Kinsman");
    Session.NetStealth = 0;
    Session.NetOpen = 0;
    Session.CommProtocol = COMM_PROTOCOL_MULTI_E_COMP;
    Session.MaxAhead = Session.FrameSendRate * 3;
    Ipx.Set_Timing(25, (unsigned int)-1, 1000);
    if (getenv("KINSMAN_LOAD") && *getenv("KINSMAN_LOAD") == '1' && !Kin_Net_Load()) {
        Kin_Say("net noload");
        return false;
    }
    Kin_Say("net start");
    return true;
#else
    return false;
#endif
}

// For Assign_Houses(): everybody's friends. The same on every screen.
void Kin_Net_Friends()
{
    if (!Spec() || Session.Type != GAME_IPX || !Together) {
        return;
    }
    for (int a = 0; a < Session.Players.Count() + Session.Options.AIPlayers; a++) {
        for (int b = 0; b < Session.Players.Count() + Session.Options.AIPlayers; b++) {
            // the people on one side, the computer's armies on the other
            if (a != b && (a < Session.Players.Count()) == (b < Session.Players.Count())) {
                HouseClass::As_Pointer((HousesType)(HOUSE_MULTI1 + a))->Allies |= 1L << (HOUSE_MULTI1 + b);
            }
        }
    }
}
