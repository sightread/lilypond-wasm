\version "2.26.0"

%% Removes the engravers whose output event-document.ily never reads: they only draw. What stays
%% is read by the sidecar, or changes events or beams for one that is (Toe_heel_engraver rewrites
%% events, and Break_align_engraver affects beams). Compare a full corpus after changing this.

translationOnly = \with {
  \remove "Alteration_glyph_engraver"
  \remove "Arpeggio_engraver"
  \remove "Axis_group_engraver"
  \remove "Bar_number_engraver"
  \remove "Beam_collision_engraver"
  \remove "Bend_engraver"
  \remove "Centered_bar_number_align_engraver"
  \remove "Cluster_spanner_engraver"
  \remove "Collision_engraver"
  \remove "Concurrent_hairpin_engraver"
  \remove "Cue_clef_engraver"
  \remove "Dot_column_engraver"
  \remove "Dots_engraver"
  \remove "Dynamic_align_engraver"
  \remove "Dynamic_engraver"
  \remove "Extender_engraver"
  \remove "Figured_bass_engraver"
  \remove "Figured_bass_position_engraver"
  \remove "Finger_glide_engraver"
  \remove "Fingering_column_engraver"
  \remove "Fingering_engraver"
  \remove "Font_size_engraver"
  \remove "Footnote_engraver"
  \remove "Forbid_line_break_engraver"
  \remove "Glissando_engraver"
  \remove "Grace_spacing_engraver"
  \remove "Grob_pq_engraver"
  \remove "Horizontal_script_engraver"
  \remove "Hyphen_engraver"
  \remove "Instrument_name_engraver"
  \remove "Instrument_switch_engraver"
  \remove "Jump_engraver"
  \remove "Keep_alive_together_engraver"
  \remove "Laissez_vibrer_engraver"
  \remove "Ledger_line_engraver"
  \remove "Ligature_bracket_engraver"
  \remove "Lyric_engraver"
  \remove "Mark_engraver"
  \remove "Merge_mmrest_numbers_engraver"
  \remove "Metronome_mark_engraver"
  \remove "New_fingering_engraver"
  \remove "Non_musical_script_column_engraver"
  \remove "Note_head_line_engraver"
  \remove "Note_spacing_engraver"
  \remove "Optional_material_bracket_engraver"
  \remove "Parenthesis_engraver"
  \remove "Phrasing_slur_engraver"
  \remove "Piano_pedal_align_engraver"
  \remove "Piano_pedal_engraver"
  \remove "Pitched_trill_engraver"
  \remove "Pure_from_neighbor_engraver"
  \remove "Repeat_tie_engraver"
  \remove "Rest_collision_engraver"
  \remove "Script_column_engraver"
  \remove "Script_engraver"
  \remove "Script_row_engraver"
  \remove "Separating_line_group_engraver"
  \remove "Spacing_engraver"
  \remove "Span_arpeggio_engraver"
  \remove "Span_bar_engraver"
  \remove "Span_bar_stub_engraver"
  \remove "Spanner_break_forbid_engraver"
  \remove "Spanner_tracking_engraver"
  \remove "Staff_collecting_engraver"
  \remove "Staff_highlight_engraver"
  \remove "Staff_symbol_engraver"
  \remove "Stanza_number_align_engraver"
  \remove "Stanza_number_engraver"
  \remove "System_start_delimiter_engraver"
  \remove "Text_engraver"
  \remove "Text_mark_engraver"
  \remove "Text_spanner_engraver"
  \remove "Time_signature_engraver"
  \remove "Trill_spanner_engraver"
  \remove "Vertical_align_engraver"
  \remove "Volta_engraver"
}

\layout {
  \context { \Score \translationOnly }
  \context { \Staff \translationOnly }
  \context { \DrumStaff \translationOnly }
  \context { \RhythmicStaff \translationOnly }
  \context { \Voice \translationOnly }
  \context { \CueVoice \translationOnly }
  \context { \DrumVoice \translationOnly }
  \context { \Dynamics \translationOnly }
  \context { \Lyrics \translationOnly }
  \context { \PianoStaff \translationOnly }
  \context { \GrandStaff \translationOnly }
  \context { \StaffGroup \translationOnly }
  \context { \ChoirStaff \translationOnly }
}
