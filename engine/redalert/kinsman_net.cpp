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
