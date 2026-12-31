;; Stands in for Guile's reader of source locations, which bake.mjs removes from compiled files.
;; (system vm debug) asks for them when it describes a procedure or prints a backtrace.
(define-module (system vm dwarf)
  #:export (elf->dwarf-context
            read-die-roots
            die-line-prog line-prog-advance line-prog-scan-to-pc
            find-die-by-pc die-ref die-low-pc die-high-pc die-ctx ctx-die ctx-children))

(define (elf->dwarf-context elf) #f)

(define-values (read-die-roots
                die-line-prog line-prog-advance line-prog-scan-to-pc
                find-die-by-pc die-ref die-low-pc die-high-pc die-ctx ctx-die ctx-children)
  (values #f #f #f #f #f #f #f #f #f #f #f))
