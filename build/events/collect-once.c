/* The events engine's memory management, linked with --wrap over the collector's own.

   The collector finds roots by scanning the C stack, and WebAssembly keeps locals where it
   cannot see them.  The full engine spills every pointer to memory for its sake, which would
   make this one 9.3 MB instead of 5.9.  This engine collects only once, in
   collect_for_snapshot: whatever only the abandoned stack frames refer to is garbage then.  A
   restored engine never collects.  It takes memory from the end of the heap and frees it all by
   going away.  */
#include <gc/gc.h>
#include <gc/gc_mark.h>
#include <libguile.h>
#include <malloc.h>
#include <stddef.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

enum { GRANULE = 8, CHUNK = 1 << 20, REFILL = 4096 };

static int restored;
static char *first, *next, *end;

void engine_restored (void) { restored = 1; }

/* Zeroed memory that is never freed. */
static void *
take (size_t size)
{
  size = (size + GRANULE - 1) & ~(size_t) (GRANULE - 1);
  if (size > (size_t) (end - next))
    {
      size_t want = size > CHUNK ? size : CHUNK;
      char *chunk = sbrk (want + GRANULE);
      if (chunk == (char *) -1)
        return GC_get_oom_fn () (size);
      if (chunk != end) /* The C allocator took memory in between.  */
        next = (char *) (((size_t) chunk + GRANULE - 1) & ~(size_t) (GRANULE - 1));
      if (!first)
        first = next;
      end = chunk + want + GRANULE;
    }
  void *result = next;
  next += size;
  return result;
}

#define WRAP(type, name, params, args, when_restored)                         \
  type __real_##name params;                                                  \
  type __wrap_##name params                                                   \
  {                                                                           \
    if (!restored)                                                            \
      return __real_##name args;                                              \
    when_restored                                                             \
  }

WRAP (void *, GC_malloc, (size_t n), (n), { return take (n); })
WRAP (void *, GC_malloc_atomic, (size_t n), (n), { return take (n); })
WRAP (void *, GC_generic_malloc, (size_t n, int kind), (n, kind), { return take (n); })
WRAP (void *, GC_malloc_explicitly_typed, (size_t n, GC_word d), (n, d), { return take (n); })
WRAP (void, GC_free, (void *p), (p), { return; })
/* Memory from `take' has no recorded size, so growing it can copy its neighbor's bytes too.  */
WRAP (void *, GC_realloc, (void *old, size_t size), (old, size), {
  void *result = take (size);
  if (old)
    {
      size_t old_size = (char *) old < first ? GC_size (old) : (size_t) ((char *) result - (char *) old);
      memcpy (result, old, old_size < size ? old_size : size);
    }
  return result;
})
WRAP (void, GC_generic_malloc_many, (size_t n, int kind, void **list), (n, kind, list), {
  size_t count = n < REFILL ? REFILL / n : 1;
  char *p = take (n * count);
  for (size_t i = 0; i + 1 < count; i++)
    *(void **) (p + i * n) = p + (i + 1) * n;
  *list = p;
})
WRAP (void, GC_register_finalizer_no_order,
      (void *p, GC_finalization_proc f, void *data, GC_finalization_proc *old_f, void **old_data),
      (p, f, data, old_f, old_data), {
        if (old_f)
          *old_f = 0;
        if (old_data)
          *old_data = 0;
      })
WRAP (int, GC_invoke_finalizers, (void), (), { return 0; })
WRAP (int, GC_general_register_disappearing_link, (void **link, const void *p), (link, p),
      { return GC_SUCCESS; })
WRAP (int, GC_unregister_disappearing_link, (void **link), (link), { return 1; })
WRAP (int, GC_move_disappearing_link, (void **from, void **to), (from, to),
      { return GC_SUCCESS; })

void __real_GC_gcollect (void);
void __wrap_GC_gcollect (void) {}
void __wrap_GC_gcollect_and_unmap (void) {}
int __wrap_GC_collect_a_little (void) { return 0; }

/* Guile's test for a mutable pair: literals live outside the heap.  */
int __real_GC_is_heap_ptr (const void *p);
int
__wrap_GC_is_heap_ptr (const void *p)
{
  return (first && (const char *) p >= first) || __real_GC_is_heap_ptr (p);
}

/* Memory freed while booting is zeroed, so that the snapshot holds nothing dead.  */
void __real_free (void *p);
void
__wrap_free (void *p)
{
  if (p && !restored)
    memset (p, 0, malloc_usable_size (p));
  __real_free (p);
}

void *__real_realloc (void *old, size_t size);
void *
__wrap_realloc (void *old, size_t size)
{
  if (!old || restored)
    return __real_realloc (old, size);
  void *result = malloc (size);
  if (result)
    {
      size_t old_size = malloc_usable_size (old);
      memcpy (result, old, old_size < size ? old_size : size);
      __wrap_free (old);
    }
  return result;
}

/* Sets one bit per granule of a reachable object. */
static void
note_reachable (void *object, size_t size, void *bitmap)
{
  size_t from = (size_t) object / GRANULE, to = ((size_t) object + size) / GRANULE;
  for (size_t i = from; i < to; i++)
    ((unsigned char *) bitmap)[i / 8] |= 1 << i % 8;
}

/* Collects, then zeroes everything that is not in use, so that the snapshot compresses.  */
void
collect_for_snapshot (void)
{
  scm_thread *thread = SCM_I_THREAD_DATA (scm_current_thread ());
  GC_enable ();
  __real_GC_gcollect ();
  GC_invoke_finalizers ();
  memset (thread->freelists, 0, sizeof thread->freelists);
  memset (thread->pointerless_freelists, 0, sizeof thread->pointerless_freelists);
  __real_GC_gcollect ();
  GC_disable ();

  enum { PAGE = 4096 };
  size_t top = (size_t) sbrk (0);
  unsigned char *reachable = calloc (top / GRANULE / 8 + 1, 1);
  GC_enumerate_reachable_objects_inner (note_reachable, reachable);
  for (size_t page = PAGE; page < top; page += PAGE)
    if (__real_GC_is_heap_ptr ((void *) page))
      for (size_t p = page; p < page + PAGE; p += GRANULE)
        if (!(reachable[p / GRANULE / 8] >> p / GRANULE % 8 & 1))
          *(uint64_t *) p = 0;
  memset (reachable, 0, top / GRANULE / 8 + 1);
  free (reachable);
}

/* Recurses until it has overwritten enough C stack, which never happens when its frames are
   WebAssembly locals.  */
void *__wrap_GC_clear_stack (void *result) { return result; }
