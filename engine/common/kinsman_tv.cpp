// Draws no window: hands every picture that is asked for, as a JPEG, to the program that started the game, and takes the
// players' buttons from it. Part of a changed version of Vanilla Conquer, made for the TV by Kinsman Software; see CHANGES.md.
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or (at your option) any later version,
// with the additional terms in License.txt.
//
// Talk on the socket (127.0.0.1, port in KINSMAN_PORT). From here: a letter, the length (4 bytes, big end first), then that
// many bytes: J a picture, S a line. To here: lines.  w = send one more picture   a <axis 0-5> <-32767..32767>
//   z <0|1> stand quite still (a page's copies that play each other; a program is stopped by its launcher instead)
//   m <x> <y> the pointer to a place (640x400)   b <SDL controller button> <0|1>   k <SDL scancode> <0|1>   p <0|1> the TV's menu is open   q = quit
//
// As a page (Emscripten; a phone, or any computer's browser) there is no socket: the page reads the picture from shared memory and
// calls kin_line() with the same lines. Packets for the other players go through the page too (Kin_Net_*, see wspudp.cpp).
#include "kinsman_tv.h"
#include <chrono>
#include <SDL.h>
#ifdef __EMSCRIPTEN__
#include <atomic>
#include <deque>
#include <emscripten.h>
#include <emscripten/threading.h>
#include <emscripten/wasmfs.h>
#include <mutex>
#include <sys/stat.h>
#else
#include <atomic>
#include <sys/mman.h>
#include <sys/stat.h>
#include <turbojpeg.h>
#endif
#include <algorithm>
#include <arpa/inet.h>
#include <cerrno>
#include <csignal>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fcntl.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <poll.h>
#include <string>
#include <sys/socket.h>
#include <unistd.h>
#include <vector>

static int Sock = -1;
static int Wanted = 0;
static int Quality = 88;
static int Times = 2;
#ifndef __EMSCRIPTEN__
static tjhandle Jpeg = nullptr;
#endif
static std::string In;
static bool away = false;
static std::vector<unsigned char> Out; // the last picture
static size_t OutSize = 0;

bool Kin_On()
{
#ifdef __EMSCRIPTEN__
    return true;
#endif
    static const bool on = getenv("KINSMAN_PORT") && atoi(getenv("KINSMAN_PORT")) > 0;
    return on;
}

static int Env(const char* name, int other, int lo, int hi)
{
    const char* v = getenv(name);
    const int n = v ? atoi(v) : other;
    return n < lo || n > hi ? other : n;
}

#ifdef __EMSCRIPTEN__
static std::mutex Lock; // the page's thread and the game's
static std::deque<std::vector<unsigned char>> NetIn;
static uint32_t Frame[640 * 400 * 2];
static std::atomic<int> FrameSize(0), FrameCount(0);
static std::atomic<bool> Still(false); // the game's own thread waits, wherever it is

static void Stand_Still()
{
    while (Still) {
        emscripten_thread_sleep(20);
    }
}

extern "C" {
EMSCRIPTEN_KEEPALIVE void kin_line(const char* l)
{
    if (l[0] == 'z') {
        Still = atoi(l + 1) != 0;
        return;
    }
    std::lock_guard<std::mutex> g(Lock);
    In += l;
    In += '\n';
}
EMSCRIPTEN_KEEPALIVE const void* kin_frame()
{
    return Frame;
}
EMSCRIPTEN_KEEPALIVE int kin_size() // width << 16 | height
{
    return FrameSize;
}
EMSCRIPTEN_KEEPALIVE int kin_count()
{
    return FrameCount;
}
// A packet from another player: the first byte says from which seat (1-8).
EMSCRIPTEN_KEEPALIVE void kin_packet(const unsigned char* p, int n)
{
    std::lock_guard<std::mutex> g(Lock);
    if (n > 1 && n <= 1025 && NetIn.size() < 512) {
        NetIn.emplace_back(p, p + n);
    }
}
}

int Kin_Net_Read(void* to, int room, int* seat)
{
    Stand_Still();
    std::lock_guard<std::mutex> g(Lock);
    if (NetIn.empty()) {
        return 0;
    }
    const std::vector<unsigned char> p = NetIn.front();
    NetIn.pop_front();
    const int n = (int)p.size() - 1;
    if (n > room) {
        return 0;
    }
    *seat = p[0];
    memcpy(to, p.data() + 1, n);
    return n;
}

void Kin_Net_Write(const void* what, int n, int seat)
{
    MAIN_THREAD_ASYNC_EM_ASM({ Module.kinSend($0, $1, $2); _free($0); }, memcpy(malloc(n), what, n), n, seat);
}

// The discs and the saved games are in the browser's private files (OPFS): nothing is held in memory.
void Kin_Files()
{
    wasmfs_create_directory("/avs", 0777, wasmfs_create_opfs_backend());
    mkdir("/avs/saved", 0777);
}

// A browser's timers are exact in a window that is being used, and may be 10 times too long elsewhere (a computer that draws for the TV).
// So: how much too long was it lately? If much, the time is waited out awake.
void Kin_Sleep(double ms)
{
    static std::atomic<int> late(0); // of a millisecond, 1/100
    static std::atomic<int> tries(0);
    const double until = emscripten_get_now() + ms;
    if (late < 400 || ++tries % 120 == 0) {
        emscripten_thread_sleep(ms);
        const double over = emscripten_get_now() - until;
        late = (int)((late * 3 + (over > 0 ? over : 0) * 100) / 4);
    } else {
        while (emscripten_get_now() < until) {
        }
    }
}

bool Kin_Start()
{
    return true;
}

void Kin_Say(const char* line)
{
    MAIN_THREAD_ASYNC_EM_ASM({ Module.kinSay(UTF8ToString($0)); _free($0); }, strdup(line));
}

#else
bool Kin_Start()
{
    if (Sock >= 0) {
        return true;
    }
    signal(SIGPIPE, SIG_IGN);
    Quality = Env("KINSMAN_QUALITY", 88, 20, 98);
    Times = Env("KINSMAN_TIMES", 2, 1, 3);
    Jpeg = tjInitCompress();
    Sock = socket(AF_INET, SOCK_STREAM, 0);
    sockaddr_in a = {};
    a.sin_family = AF_INET;
    a.sin_port = htons((uint16_t)atoi(getenv("KINSMAN_PORT")));
    a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    if (!Jpeg || Sock < 0 || connect(Sock, (sockaddr*)&a, sizeof(a)) != 0) {
        fprintf(stderr, "KINSMAN:fail nobody listens\n");
        return false;
    }
    int one = 1;
    setsockopt(Sock, IPPROTO_TCP, TCP_NODELAY, &one, sizeof(one));
    fcntl(Sock, F_SETFL, fcntl(Sock, F_GETFL) | O_NONBLOCK);
    return true;
}

static void Send(unsigned char kind, const unsigned char* what, size_t n)
{
    const unsigned char head[5] = {
        kind, (unsigned char)(n >> 24), (unsigned char)(n >> 16), (unsigned char)(n >> 8), (unsigned char)n};
    const unsigned char* part[2] = {head, what};
    const size_t size[2] = {sizeof(head), n};
    for (int i = 0; i < 2; i++) {
        size_t done = 0;
        while (done < size[i]) {
            const ssize_t s = send(Sock, part[i] + done, size[i] - done, 0);
            if (s > 0) {
                done += s;
            } else if (s < 0 && (errno == EAGAIN || errno == EINTR)) {
                pollfd p = {Sock, POLLOUT, 0};
                poll(&p, 1, 1000);
            } else {
                _exit(0); // the program that started us has gone
            }
        }
    }
}

void Kin_Say(const char* line)
{
    if (Sock >= 0) {
        Send('S', (const unsigned char*)line, strlen(line));
    }
}

#endif

static bool Small = false; // "f 1": the TV couldn't show the big picture: two side by side come dot for dot then (1280x480)

void Focus_Loss();
void Focus_Restore();
void Set_Video_Mouse(int x, int y);
bool Kin_May_Hold(); // redalert/winstub.cpp
void Kin_Side_Scroll(int column, bool up); // redalert/winstub.cpp
void Kin_Follow(int how);                  // redalert/winstub.cpp: the view follows what is selected
void Kin_Follow_Tick();
void Kin_Net_Save_Asked(int all);         // redalert/kinsman_net.cpp: the copies drifted apart
void Kin_Auto_Asked(int on);              // redalert/kinsman_net.cpp: TFN mode, the computer plays for a while

static void Line(const char* l)
{
    int x = 0, y = 0;
    SDL_Event e;
    SDL_zero(e);
    if (l[0] == 'w') {
        if (Wanted < 4) {
            Wanted++;
        }
    } else if (l[0] == 'a' && sscanf(l + 1, "%d %d", &x, &y) == 2 && x >= 0 && x < SDL_CONTROLLER_AXIS_MAX) {
        e.type = SDL_CONTROLLERAXISMOTION;
        e.caxis.axis = (Uint8)x;
        e.caxis.value = (Sint16)(y < -32767 ? -32767 : y > 32767 ? 32767 : y);
        SDL_PushEvent(&e);
    } else if (l[0] == 'b' && sscanf(l + 1, "%d %d", &x, &y) == 2 && x >= 0 && x < SDL_CONTROLLER_BUTTON_MAX) {
        e.type = y ? SDL_CONTROLLERBUTTONDOWN : SDL_CONTROLLERBUTTONUP;
        e.cbutton.button = (Uint8)x;
        e.cbutton.state = y ? SDL_PRESSED : SDL_RELEASED;
        SDL_PushEvent(&e);
    } else if (l[0] == 'k' && sscanf(l + 1, "%d %d", &x, &y) == 2 && x > 0 && x < 256) {
        e.type = y ? SDL_KEYDOWN : SDL_KEYUP;
        e.key.keysym.scancode = (SDL_Scancode)x;
        e.key.state = y ? SDL_PRESSED : SDL_RELEASED;
        SDL_PushEvent(&e);
    } else if (l[0] == 'm' && sscanf(l + 1, "%d %d", &x, &y) == 2) {
        Set_Video_Mouse(x, y);
    } else if (l[0] == 'p' || l[0] == 'P') {
        // the game's own way to be quiet, as if its window were in the background; Kin_Input then holds it still
        // ("p": never in a game over the network, the others go on; "P": even then, when every copy is held at once,
        // as the copies of one split screen are: its clocks stop meanwhile, see Kin_HeldMs)
        const bool now = l[1] && atoi(l + 1) != 0 && (l[0] == 'P' || Kin_May_Hold());
        if (now != away) {
            away = now;
            if (now) {
                Focus_Loss();
            } else {
                Focus_Restore();
            }
        }
    } else if (l[0] == 'A') {
        // "A 1": (TFN mode only) the computer plays this side for a while; "A 0": it stops (kinsman_net.cpp)
        Kin_Auto_Asked(l[1] ? atoi(l + 1) : 1);
    } else if (l[0] == 'R') {
        // "R 1": this copy's game for all the copies, and its view; "R 0": its view only (the copies drifted apart; kinsman_net.cpp)
        Kin_Net_Save_Asked(l[1] ? atoi(l + 1) : 1);
    } else if (l[0] == 'v') {
        Kin_Follow(l[1] ? atoi(l + 1) : -1);
    } else if (l[0] == 'w' && sscanf(l + 1, "%d %d", &x, &y) == 2) {
        // "w column step": one column of the sidebar a step up (step less than 0) or down
        Kin_Side_Scroll(x, y < 0);
    } else if (l[0] == 'f') {
        Small = l[1] && atoi(l + 1) != 0;
    } else if (l[0] == 'q') {
        e.type = SDL_QUIT;
        SDL_PushEvent(&e);
    }
}

static void Hear()
{
#ifdef __EMSCRIPTEN__
    std::string all;
    {
        std::lock_guard<std::mutex> g(Lock);
        all.swap(In);
    }
    size_t end;
    while ((end = all.find('\n')) != std::string::npos) {
        Line(all.substr(0, end).c_str());
        all.erase(0, end + 1);
    }
#else
    char b[2048];
    for (;;) {
        const ssize_t n = recv(Sock, b, sizeof(b), 0);
        if (n == 0 || (n < 0 && errno != EAGAIN && errno != EINTR)) {
            _exit(0);
        }
        if (n < 0) {
            break;
        }
        In.append(b, n);
    }
    size_t at;
    while ((at = In.find('\n')) != std::string::npos) {
        const std::string l = In.substr(0, at);
        In.erase(0, at + 1);
        Line(l.c_str());
    }
#endif
}

void Kin_Input()
{
#ifdef __EMSCRIPTEN__
    Stand_Still();
#endif
    static bool inside = false;
#ifdef __EMSCRIPTEN__
    const bool ready = true;
#else
    const bool ready = Sock >= 0;
#endif
    if (!ready || inside) {
        return;
    }
    inside = true;
    Kin_Follow_Tick();
    Hear();
    // The TV's menu is open: nothing moves until it closes. The picture as it was is given out meanwhile.
    extern unsigned long long Kin_HeldMs; // timer.cpp
    const auto heldFrom = std::chrono::steady_clock::now();
    unsigned long long heldWas = 0;
    while (away && !SDL_HasEvent(SDL_QUIT)) {
        // the clocks leave out the time held (counted as it goes, so a long hold never jumps at once)
        const unsigned long long ms = (unsigned long long)std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - heldFrom).count();
        Kin_HeldMs += ms - heldWas;
        heldWas = ms;
#ifdef __EMSCRIPTEN__
        SDL_Delay(50);
#else
        if (Wanted > 0 && OutSize > 0) {
            Wanted--;
            Send('J', Out.data(), OutSize);
            SDL_Delay(50);
        }
        pollfd p = {Sock, POLLIN, 0};
        poll(&p, 1, 100);
#endif
        Hear();
    }
    inside = false;
}

#ifndef __EMSCRIPTEN__
// 2 to 8 players on one TV: as many copies of the game (KINSMAN_SEAT=1, 2...; KINSMAN_SPLITS=how many) put their pictures into one
// piece of shared memory (KINSMAN_SPLIT=<a file of the launcher's>), and the first copy sends them all as one picture: two side by
// side, every 2 dots as 3; 3 or 4 in two rows of 2, 5 or 6 in two rows of 3, dot for dot (the TV makes it bigger); 7 or 8 in two rows
// of 4, each three quarters as big. A last row that isn't full is in the middle.
struct Views
{
    std::atomic<uint32_t> newest[8]; // 0: none yet, else 1 + which of the two
    std::atomic<uint32_t> size[8];   // width << 16 | height
    uint32_t dots[8][2][640 * 720];
    std::atomic<uint32_t> talk[8]; // till when (Now()) the player's own sound plays: a border in their colour
};

static uint32_t Now()
{
    timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t); // (the same clock in every copy)
    return (uint32_t)(t.tv_sec * 1000 + t.tv_nsec / 1000000);
}

static Views* Split()
{
    static Views* both = nullptr;
    static bool tried = false;
    if (!tried) {
        tried = true;
        const char* name = getenv("KINSMAN_SPLIT");
        const int f = name && *name ? open(name, O_RDWR | O_CREAT, 0600) : -1;
        if (f >= 0 && ftruncate(f, sizeof(Views)) == 0) {
            void* p = mmap(nullptr, sizeof(Views), PROT_READ | PROT_WRITE, MAP_SHARED, f, 0);
            both = p == MAP_FAILED ? nullptr : (Views*)p;
        }
        if (f >= 0) {
            close(f);
        }
    }
    return both;
}

static uint32_t Mix(uint32_t a, uint32_t b)
{
    return (a & b) + (((a ^ b) & 0xFEFEFEFEu) >> 1);
}

static void Wider(const uint32_t* from, int w, uint32_t* to)
{
    for (int x = 0; x + 1 < w; x += 2, to += 3) {
        to[0] = from[x];
        to[1] = Mix(from[x], from[x + 1]);
        to[2] = from[x + 1];
    }
}

void Kin_Talk(int ms)
{
    Views* all = Split();
    if (all) {
        all->talk[Env("KINSMAN_SEAT", 1, 1, 8) - 1] = Now() + (uint32_t)ms;
    }
}

// Each player's colour (KINSMAN_NET: ...;<seat>,<country>,<colour>,<name>;...), as the game draws it
static uint32_t Colour(int seat)
{
    static uint32_t of[8] = {0};
    static bool read = false;
    if (!read) {
        read = true;
        static const uint32_t rgb[8] = {0xF0D020, 0x60C0FF, 0xE83030, 0x40D050, 0xFF9020, 0xB0B0B0, 0x3060F0, 0xA07040};
        const char* net = getenv("KINSMAN_NET");
        for (const char* p = net ? strchr(net, ';') : nullptr; p; p = strchr(p + 1, ';')) {
            int s = 0, house = 0, c = 0;
            if (sscanf(p + 1, "%d,%d,%d", &s, &house, &c) == 3 && s >= 1 && s <= 8 && c >= 0 && c <= 7) {
                of[s - 1] = rgb[c];
            }
        }
        for (int i = 0; i < 8; i++) {
            if (!of[i]) {
                of[i] = 0xFFFFFF;
            }
        }
    }
    return of[seat];
}

// A frame in that colour round a part (x0, y0, w x h of the picture W wide), `d` dots thick
static void Frame_Round(std::vector<uint32_t>& big, int W, int x0, int y0, int w, int h, int d, uint32_t c)
{
    for (int y = y0; y < y0 + h; y++) {
        const bool edge = y < y0 + d || y >= y0 + h - d;
        uint32_t* row = &big[(size_t)y * W];
        if (edge) {
            std::fill(row + x0, row + x0 + w, c);
        } else {
            std::fill(row + x0, row + x0 + d, c);
            std::fill(row + x0 + w - d, row + x0 + w, c);
        }
    }
}

static bool Talking(Views* all, int i)
{
    return (int32_t)(all->talk[i] - Now()) > 0;
}

// This copy's part; the first copy's answer: is there a picture to send (W x H dots in `big`)?
static bool All_Views(Views* all, const void* pixels, int w, int h, int pitch, std::vector<uint32_t>& big, int& W, int& H)
{
    static const int me = Env("KINSMAN_SEAT", 1, 1, 8) - 1, many = Env("KINSMAN_SPLITS", 2, 2, 8);
    // each copy's height: 400, or 480 for two; "fill the TV" (KINSMAN_HIGH): 720 for two, 7 or 8; 540 for 5 or 6
    static const int high = Env("KINSMAN_HIGH", many > 2 ? 400 : 480, 400, 720);
    if (w != 640 || h > high) {
        return false;
    }
    const uint32_t next = all->newest[me] == 1 ? 1 : 0;
    for (int y = 0; y < h; y++) {
        memcpy(&all->dots[me][next][y * w], (const unsigned char*)pixels + (size_t)y * pitch, (size_t)w * 4);
    }
    all->size[me] = w << 16 | h;
    all->newest[me] = next + 1;
    if (me != 0 || Wanted <= 0) {
        return false;
    }
    if (many > 2) {
        // rows of 2, 3 or 4; 7 or 8: each 3/4 as big (480 x 300), so the picture stays 1920 wide
        const int cols = many <= 4 ? 2 : many <= 6 ? 3 : 4, tw = cols == 4 ? 480 : 640, th = cols == 4 ? high * 3 / 4 : high;
        W = cols * tw;
        H = 2 * th;
        big.assign((size_t)W * H, 0);
        for (int i = 0; i < many; i++) {
            const uint32_t n = all->newest[i];
            const int lines = all->size[i] & 0xFFFF;
            const int row = i / cols, inRow = row == 0 ? cols : many - cols;
            const int x0 = (cols - inRow) * tw / 2 + (i % cols) * tw, y0 = row * th;
            if (n < 1 || n > 2 || lines > high) {
                continue;
            }
            const uint32_t* from = all->dots[i][n - 1];
            const int h = lines * th / high;
            for (int y = 0; y < h; y++) {
                uint32_t* to = &big[(size_t)(y0 + y) * W + x0];
                if (tw == 640) {
                    memcpy(to, from + y * 640, 640 * 4);
                    continue;
                }
                const uint32_t* a = from + (y * 4 / 3) * 640;
                for (int x = 0; x < tw; x++) {
                    const int sx = x * 4 / 3;
                    to[x] = (x * 4) % 3 ? Mix(a[sx], a[sx + 1 < 640 ? sx + 1 : sx]) : a[sx];
                }
            }
            if (Talking(all, i)) {
                Frame_Round(big, W, x0, y0, tw, th, 6, Colour(i));
                continue;
            }
            // lines around each part
            for (int y = y0; y < y0 + th; y++) {
                for (int d = 0; d < 2; d++) {
                    big[(size_t)y * W + x0 + d] = big[(size_t)y * W + x0 + tw - 1 - d] = 0x8090A0;
                }
            }
            for (int d = 0; d < 2; d++) {
                std::fill(big.begin() + (size_t)(y0 + d) * W + x0, big.begin() + (size_t)(y0 + d) * W + x0 + tw, 0x8090A0u);
                std::fill(big.begin() + (size_t)(y0 + th - 1 - d) * W + x0, big.begin() + (size_t)(y0 + th - 1 - d) * W + x0 + tw, 0x8090A0u);
            }
        }
        return true;
    }
    const bool tight = Small;
    W = tight ? 1280 : 1920;
    H = tight ? high : high * 3 / 2;
    big.assign((size_t)W * H, 0);
    for (int i = 0; i < many; i++) {
        const uint32_t n = all->newest[i];
        const int lines = all->size[i] & 0xFFFF;
        if (n < 1 || n > 2 || lines > high) {
            continue;
        }
        const uint32_t* from = all->dots[i][n - 1];
        if (tight) {
            for (int y = 0; y < lines; y++) {
                memcpy(&big[(size_t)((high - lines) / 2 + y) * W + i * 640], from + y * 640, 640 * 4);
            }
            continue;
        }
        const int top = (high - lines) / 4 * 3;
        for (int y = 0; y + 1 < lines; y += 2) {
            uint32_t* to = &big[(size_t)(top + y / 2 * 3) * W + i * 960];
            Wider(from + y * 640, 640, to);
            Wider(from + (y + 1) * 640, 640, to + 2 * W);
            for (int x = 0; x < 960; x++) {
                to[W + x] = Mix(to[x], to[2 * W + x]);
            }
        }
    }
    // a line between them
    for (int y = 0; y < H; y++) {
        for (int x = W / 2 - 2; x < W / 2 + 2; x++) {
            big[(size_t)y * W + x] = 0x8090A0;
        }
    }
    for (int i = 0; i < many; i++) {
        if (Talking(all, i)) {
            Frame_Round(big, W, i * W / 2, 0, W / 2, H, tight ? 6 : 9, Colour(i));
        }
    }
    return true;
}
#else
void Kin_Talk(int)
{
}
#endif

void Kin_Picture(const void* pixels, int w, int h, int pitch)
{
    Kin_Input();
#ifdef __EMSCRIPTEN__
    if (w * h <= (int)(sizeof(Frame) / 4)) {
        for (int y = 0; y < h; y++) { // as a canvas wants it: red, green, blue, solid
            const uint32_t* from = (const uint32_t*)((const unsigned char*)pixels + (size_t)y * pitch);
            uint32_t* to = Frame + (size_t)y * w;
            for (int x = 0; x < w; x++) {
                const uint32_t c = from[x];
                to[x] = 0xFF000000u | (c & 0xFF00u) | ((c >> 16) & 0xFFu) | ((c & 0xFFu) << 16);
            }
        }
        FrameSize = w << 16 | h;
        FrameCount++;
    }
#else
    static std::vector<uint32_t> big;
    int W = w * Times, H = h * Times;
    Views* both = Split();
    if (both && !All_Views(both, pixels, w, h, pitch, big, W, H)) {
        return;
    }
    if (Sock < 0 || Wanted <= 0) {
        return;
    }
    // Whole multiples: the small letters stay sharp on a big TV.
    big.resize((size_t)W * H);
    for (int y = 0; y < h && !both; y++) {
        const uint32_t* from = (const uint32_t*)((const unsigned char*)pixels + (size_t)y * pitch);
        uint32_t* to = &big[(size_t)y * Times * W];
        for (int x = 0; x < w; x++) {
            for (int t = 0; t < Times; t++) {
                to[x * Times + t] = from[x];
            }
        }
        for (int t = 1; t < Times; t++) {
            memcpy(to + (size_t)t * W, to, (size_t)W * 4);
        }
    }
    unsigned long size = tjBufSize(W, H, TJSAMP_444);
    Out.resize(size);
    unsigned char* p = Out.data();
    // (a colour for every 2x2 dots: the kind of JPEG that every TV can read. With a colour for every dot, 4:4:4, a split screen was
    // heard but not seen on a Hisense Roku TV)
    if (tjCompress2(Jpeg, (const unsigned char*)big.data(), W, W * 4, H, TJPF_BGRX, &p, &size,
                    both || Times == 2 ? TJSAMP_420 : TJSAMP_444, Quality, TJFLAG_NOREALLOC) != 0) {
        OutSize = 0;
        return;
    }
    Wanted--;
    OutSize = size;
    Send('J', p, size);
#endif
}
