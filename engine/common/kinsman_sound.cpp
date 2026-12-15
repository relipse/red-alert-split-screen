// The few OpenAL functions the game uses, as a small mixer of our own, for the game as a page: Emscripten's OpenAL makes the game wait
// for the page at every call. The page fetches the finished sound with kin_sound(). Part of a changed version of Vanilla Conquer,
// made by Kinsman Software; see CHANGES.md. Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or (at your option)
// any later version, with the additional terms in License.txt.
#ifdef __EMSCRIPTEN__
#include <al.h>
#include <alc.h>
#include <deque>
#include <emscripten.h>
#include <map>
#include <mutex>
#include <string.h>
#include <vector>

struct Piece
{
    std::vector<float> l, r;
    int rate = 22050;
};
struct Voice
{
    std::deque<ALuint> queue; // the first `done` of them have been played
    size_t done = 0;
    double at = 0;
    float gain = 1;
    ALenum state = AL_INITIAL;
};
static std::mutex Lock;
static std::map<ALuint, Piece> Pieces;
static std::map<ALuint, Voice> Voices;
static ALuint Next = 1;
static ALenum Error = AL_NO_ERROR;
static bool Quiet = false;
static int Here = 1; // something to point at
#define LOCK std::lock_guard<std::mutex> guard(Lock)

static Voice* Find(ALuint s)
{
    auto i = Voices.find(s);
    if (i == Voices.end()) {
        Error = AL_INVALID_NAME;
        return nullptr;
    }
    return &i->second;
}

extern "C" {
ALCdevice* alcOpenDevice(const ALCchar*)
{
    return (ALCdevice*)&Here;
}
ALCboolean alcCloseDevice(ALCdevice*)
{
    return ALC_TRUE;
}
ALCcontext* alcCreateContext(ALCdevice*, const ALCint*)
{
    return (ALCcontext*)&Here;
}
void alcDestroyContext(ALCcontext*)
{
}
ALCdevice* alcGetContextsDevice(ALCcontext*)
{
    return (ALCdevice*)&Here;
}
ALCboolean alcMakeContextCurrent(ALCcontext*)
{
    return ALC_TRUE;
}
void alcSuspendContext(ALCcontext*)
{
    LOCK;
    Quiet = true;
}
void alcProcessContext(ALCcontext*)
{
    LOCK;
    Quiet = false;
}
ALenum alGetError(void)
{
    LOCK;
    const ALenum e = Error;
    Error = AL_NO_ERROR;
    return e;
}
void alGenBuffers(ALsizei n, ALuint* b)
{
    LOCK;
    while (n-- > 0) {
        Pieces[*b++ = Next++];
    }
}
void alDeleteBuffers(ALsizei n, const ALuint* b)
{
    LOCK;
    while (n-- > 0) {
        Pieces.erase(*b++);
    }
}
void alBufferData(ALuint b, ALenum format, const ALvoid* data, ALsizei size, ALsizei rate)
{
    const bool two = format == AL_FORMAT_STEREO16 || format == AL_FORMAT_STEREO8;
    const bool wide = format == AL_FORMAT_MONO16 || format == AL_FORMAT_STEREO16;
    const size_t step = (two ? 2 : 1) * (wide ? 2 : 1), n = data ? size / step : 0;
    Piece p;
    p.rate = rate > 0 ? rate : 22050;
    p.l.resize(n);
    if (two) {
        p.r.resize(n);
    }
    const unsigned char* d = (const unsigned char*)data;
    auto one = [&](size_t i) -> float {
        if (wide) {
            int16_t v;
            memcpy(&v, d + i * 2, 2);
            return v / 32768.0f;
        }
        return (d[i] - 128) / 128.0f;
    };
    for (size_t i = 0; i < n; i++) {
        p.l[i] = one(two ? i * 2 : i);
        if (two) {
            p.r[i] = one(i * 2 + 1);
        }
    }
    LOCK;
    auto i = Pieces.find(b);
    if (i == Pieces.end()) {
        Error = AL_INVALID_NAME;
    } else {
        i->second = std::move(p);
    }
}
void alGenSources(ALsizei n, ALuint* s)
{
    LOCK;
    while (n-- > 0) {
        Voices[*s++ = Next++];
    }
}
void alDeleteSources(ALsizei n, const ALuint* s)
{
    LOCK;
    while (n-- > 0) {
        Voices.erase(*s++);
    }
}
ALboolean alIsSource(ALuint s)
{
    LOCK;
    return Voices.count(s) ? AL_TRUE : AL_FALSE;
}
void alSourcef(ALuint s, ALenum what, ALfloat v)
{
    LOCK;
    Voice* x = Find(s);
    if (x && what == AL_GAIN) {
        x->gain = v;
    }
}
void alGetSourcei(ALuint s, ALenum what, ALint* v)
{
    LOCK;
    Voice* x = Find(s);
    *v = !x ? 0
        : what == AL_SOURCE_STATE      ? x->state
        : what == AL_BUFFERS_QUEUED    ? (ALint)x->queue.size()
        : what == AL_BUFFERS_PROCESSED ? (ALint)x->done
                                       : 0;
}
void alSourcePlay(ALuint s)
{
    LOCK;
    Voice* x = Find(s);
    if (x && x->state != AL_PLAYING) {
        if (x->state != AL_PAUSED) {
            x->done = 0;
            x->at = 0;
        }
        x->state = AL_PLAYING;
    }
}
void alSourcePause(ALuint s)
{
    LOCK;
    Voice* x = Find(s);
    if (x && x->state == AL_PLAYING) {
        x->state = AL_PAUSED;
    }
}
void alSourceStop(ALuint s)
{
    LOCK;
    Voice* x = Find(s);
    if (x && x->state != AL_INITIAL) {
        x->state = AL_STOPPED;
        x->done = x->queue.size();
        x->at = 0;
    }
}
void alSourceQueueBuffers(ALuint s, ALsizei n, const ALuint* b)
{
    LOCK;
    Voice* x = Find(s);
    while (x && n-- > 0) {
        x->queue.push_back(*b++);
    }
}
void alSourceUnqueueBuffers(ALuint s, ALsizei n, ALuint* b)
{
    LOCK;
    Voice* x = Find(s);
    if (x && (size_t)n > x->done) {
        Error = AL_INVALID_VALUE;
        return;
    }
    while (x && n-- > 0) {
        *b++ = x->queue.front();
        x->queue.pop_front();
        x->done--;
    }
}

// The page: the next n moments of sound at `rate`, left then right (n floats each).
EMSCRIPTEN_KEEPALIVE void kin_sound(float* out, int n, int rate)
{
    memset(out, 0, sizeof(float) * 2 * n);
    LOCK;
    if (Quiet) {
        return;
    }
    for (auto& i : Voices) {
        Voice& x = i.second;
        for (int k = 0; k < n && x.state == AL_PLAYING;) {
            if (x.done >= x.queue.size()) {
                x.state = AL_STOPPED;
                break;
            }
            const Piece& p = Pieces[x.queue[x.done]];
            const size_t len = p.l.size();
            const double step = (double)p.rate / rate;
            const float* l = p.l.data();
            const float* r = p.r.empty() ? l : p.r.data();
            for (; k < n && x.at < len; k++, x.at += step) {
                const size_t a = (size_t)x.at, b = a + 1 < len ? a + 1 : a;
                const float f = (float)(x.at - a);
                out[k] += (l[a] + (l[b] - l[a]) * f) * x.gain;
                out[n + k] += (r[a] + (r[b] - r[a]) * f) * x.gain;
            }
            if (x.at >= len) {
                x.at -= len;
                x.done++;
            }
        }
    }
    for (int k = 0; k < 2 * n; k++) {
        out[k] = out[k] > 1 ? 1 : out[k] < -1 ? -1 : out[k];
    }
}
}
#endif
