/* Stands in for libunistring's table of every Unicode character's name (0.86 MB), which only
   Guile's char->formal-name and formal-name->char read.  */
#include <stddef.h>
#include <stdint.h>

char *
unicode_character_name (uint32_t c, char *buffer)
{
  return NULL;
}

uint32_t
unicode_name_character (const char *name)
{
  return 0xffff; /* UNINAME_INVALID */
}
