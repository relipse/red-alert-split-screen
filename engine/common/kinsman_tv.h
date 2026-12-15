// Part of a changed version of Vanilla Conquer, made for the TV by Kinsman Software; see CHANGES.md.
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or (at your option) any later version,
// with the additional terms in License.txt.
#ifndef KINSMAN_TV_H
#define KINSMAN_TV_H
#include <stdint.h>

// Is there a program to send pictures to (KINSMAN_PORT)? Everything else here does nothing otherwise.
bool Kin_On();
// Connects. Sets up nothing on this computer's own screen.
bool Kin_Start();
// What came from the players: turned into SDL controller events. Ends the program when the launcher has gone.
void Kin_Input();
// The picture is finished (32 bits a pixel, SDL_PIXELFORMAT_ARGB8888): send it if one is wanted.
void Kin_Picture(const void* pixels, int w, int h, int pitch);
// Something for the launcher to know, one line.
void Kin_Say(const char* line);
// A split screen: this player's own sound (a unit answering, the announcer) plays for about ms milliseconds: a border in their colour.
void Kin_Talk(int ms);
#ifdef __EMSCRIPTEN__
// As a page: packets to and from the other players (seat 1-8), and where the discs are.
int Kin_Net_Read(void* to, int room, int* seat);
void Kin_Net_Write(const void* what, int n, int seat);
void Kin_Files();
#endif
#endif
