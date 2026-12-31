/*
  Stand-in for LilyPond's font code in the events build, which translates music and never
  engraves a page.  Every font is empty: glyphs are missing and text has no extent.
*/
#include "all-font-metrics.hh"
#include "file-path.hh"
#include "font-metric.hh"
#include "freetype.hh"
#include "lily-guile.hh"
#include "output-def.hh"
#include "stencil.hh"

All_font_metrics *all_fonts_global = nullptr;

namespace
{
class Empty_font : public Font_metric
{
public:
  size_t name_to_index (std::string) const override
  {
    return GLYPH_INDEX_INVALID;
  }
  Stencil text_stencil (Output_def *, const std::string &, bool,
                        const std::string &) const override
  {
    return Stencil (Box (Interval (0, 0), Interval (0, 0)), SCM_EOL);
  }
};
}

Font_metric *
select_font (Output_def *, SCM)
{
  static Font_metric *font = [] {
    auto *f = new Empty_font;
    scm_gc_protect_object (f->self_scm ());
    f->unprotect ();
    return f;
  }();
  return font;
}

void
init_freetype ()
{
}

LY_DEFINE (ly_reset_all_fonts, "ly:reset-all-fonts", 0, 0, 0, (),
           R"(
Do nothing: this build has no fonts.
           )")
{
  return SCM_UNSPECIFIED;
}

// Transform (transform.hh) is built on PangoMatrix; these are Pango's definitions of the
// operations it uses.
extern "C"
{
  void pango_matrix_concat (PangoMatrix *m, const PangoMatrix *n)
  {
    const PangoMatrix t = *m;
    m->xx = t.xx * n->xx + t.xy * n->yx;
    m->xy = t.xx * n->xy + t.xy * n->yy;
    m->yx = t.yx * n->xx + t.yy * n->yx;
    m->yy = t.yx * n->xy + t.yy * n->yy;
    m->x0 = t.xx * n->x0 + t.xy * n->y0 + t.x0;
    m->y0 = t.yx * n->x0 + t.yy * n->y0 + t.y0;
  }

  void pango_matrix_translate (PangoMatrix *m, double tx, double ty)
  {
    m->x0 = m->xx * tx + m->xy * ty + m->x0;
    m->y0 = m->yx * tx + m->yy * ty + m->y0;
  }

  void pango_matrix_scale (PangoMatrix *m, double sx, double sy)
  {
    m->xx *= sx;
    m->xy *= sy;
    m->yx *= sx;
    m->yy *= sy;
  }

  void pango_matrix_transform_point (const PangoMatrix *m, double *x, double *y)
  {
    const double px = m->xx * *x + m->xy * *y + m->x0;
    *y = m->yx * *x + m->yy * *y + m->y0;
    *x = px;
  }
}

// The skyline code asks whether a font is one of these classes.  None ever is, so their
// members exist only to complete the types.
#include "open-type-font.hh"
#include "pango-font.hh"

#define UNREACHABLE { abort (); }
Pango_font::~Pango_font () UNREACHABLE
SCM Pango_font::font_file_name () const UNREACHABLE
size_t Pango_font::name_to_index (std::string) const UNREACHABLE
Stencil Pango_font::text_stencil (Output_def *, const std::string &, bool,
                                  const std::string &) const UNREACHABLE
void Pango_font::derived_mark () const UNREACHABLE
void Pango_font::add_outline_to_skyline (Lazy_skyline_pair *, Transform const &,
                                         size_t) const UNREACHABLE
Box Pango_font::get_unscaled_indexed_char_dimensions (size_t) const UNREACHABLE
Box Pango_font::get_scaled_indexed_char_dimensions (size_t) const UNREACHABLE
Box Pango_font::get_glyph_outline_bbox (size_t) const UNREACHABLE

Open_type_font::~Open_type_font () UNREACHABLE
void Open_type_font::derived_mark () const UNREACHABLE
std::string Open_type_font::font_name () const UNREACHABLE
Interval Open_type_font::ledger_shortening_range (const std::string &) const UNREACHABLE
std::pair<Offset, bool> Open_type_font::attachment_point (const std::string &,
                                                          Direction) const UNREACHABLE
size_t Open_type_font::count () const UNREACHABLE
Box Open_type_font::get_indexed_char_dimensions (size_t) const UNREACHABLE
Box Open_type_font::get_unscaled_indexed_char_dimensions (size_t) const UNREACHABLE
size_t Open_type_font::name_to_index (std::string) const UNREACHABLE
size_t Open_type_font::index_to_charcode (size_t) const UNREACHABLE
Real Open_type_font::design_size () const UNREACHABLE
Real Open_type_font::get_units_per_EM () const UNREACHABLE
Box Open_type_font::get_glyph_outline_bbox (size_t) const UNREACHABLE
void Open_type_font::add_outline_to_skyline (Lazy_skyline_pair *, Transform const &,
                                             size_t) const UNREACHABLE

LY_DEFINE (ly_otf_font_p, "ly:otf-font?", 1, 0, 0, (SCM),
           R"(
Return @code{#f}: this build has no fonts.
           )")
{
  return SCM_BOOL_F;
}

LY_DEFINE (ly_pango_font_p, "ly:pango-font?", 1, 0, 0, (SCM),
           R"(
Return @code{#f}: this build has no fonts.
           )")
{
  return SCM_BOOL_F;
}

LY_DEFINE (ly_system_font_load, "ly:system-font-load", 1, 0, 0, (SCM),
           R"(
Return the empty font.
           )")
{
  return select_font (nullptr, SCM_EOL)->self_scm ();
}

LY_DEFINE (ly_font_config_add_directory, "ly:font-config-add-directory", 1, 0,
           0, (SCM),
           R"(
Do nothing: this build has no fonts.
           )")
{
  return SCM_UNSPECIFIED;
}

LY_DEFINE (ly_font_config_add_font, "ly:font-config-add-font", 1, 0, 0, (SCM),
           R"(
Do nothing: this build has no fonts.
           )")
{
  return SCM_UNSPECIFIED;
}
