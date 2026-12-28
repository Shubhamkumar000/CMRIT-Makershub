import { useNavigate } from "react-router-dom";

// "Back" that stays on the site: goes back when there is an earlier page in this tab, otherwise to `fallback`
// (a page opened from a shared link or in a new tab has nothing to go back to).
export function useBack(fallback: string) {
  const navigate = useNavigate();
  return () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(fallback);
  };
}
