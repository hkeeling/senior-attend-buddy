<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep course attendance scoring in the pure `src/lib/attendance-scoring.ts` module and test it independently; cutoff and points rules must not depend on rendering or database access.
- Statistics reads must paginate in stable order; the database row cap must never silently omit students or meetings.
- Resolve course student identities in the pure scoring module using recorded IDs plus conservative name corroboration for typos; retain excluded-only students and raw records, since no enrollment roster exists and names alone are not unique identifiers.
- Generate attendance PDFs from the selected course's existing scored snapshot in `src/lib/attendance-pdf.ts`; prepare downloads in the browser before the click to retain mobile user activation and avoid a second scoring implementation.
