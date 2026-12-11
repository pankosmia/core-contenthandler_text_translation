import { MenuItem, Select, FormControl, InputLabel } from "@mui/material";
import { useContext, useEffect, useState } from "react";
import { currentProjectContext, i18nContext } from "pankosmia-rcl";
import { getJson, postEmpty } from "pankosmia-lib/http";
import { enqueueSnackbar } from "notistack";
import { doI18n } from "pankosmia-lib/i18n";

const projectPathOf = (project) =>
  project
    ? `${project.source}/${project.organization}/${project.project}`
    : null;

export function BurritoSelect({ flavor }) {
  const { currentProjectRef } = useContext(currentProjectContext);
  const { i18nRef } = useContext(i18nContext);
  const [filteredSummary, setFilteredSummary] = useState(null);
  const [currentBurrito, setCurrentBurrito] = useState(null);

  // `flavor` can be an inline array (new on every render): depend on its content, not its identity
  const flavors = Array.isArray(flavor) ? flavor : [flavor];
  const flavorsKey = flavors.join(",");

  useEffect(() => {
    let cancelled = false;

    async function getSummary() {
      const response = await getJson("/api/burrito/metadata/summaries");
      if (cancelled) return;
      if (!response.ok) {
        enqueueSnackbar(
          `${doI18n("pages:core-contenthandler_juxta:error", i18nRef.current)}: ${response.status}`,
          { variant: "error" },
        );
        return;
      }

      const filtered = Object.entries(response.json).filter(([, bInfo]) =>
        flavors.includes(bInfo.flavor),
      );
      setFilteredSummary(filtered);

      // Current project is one of these flavors: just show it, don't post anything
      const currentPath = projectPathOf(currentProjectRef.current);
      const selected = filtered.find(([bName]) => bName === currentPath);
      if (selected) {
        setCurrentBurrito(selected);
        return;
      }

      // No current project (or one of another flavor): default to the first one
      const first = filtered[0] ?? null;
      setCurrentBurrito(first);
      if (first) {
        await postEmpty(`/api/app-state/current-project/${first[0]}`);
      }
    }

    getSummary();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flavorsKey, currentProjectRef.current]);

  // Only a real user choice changes the current project
  const handleChange = async (event) => {
    const selected = filteredSummary.find(
      ([bName]) => bName === event.target.value,
    );
    if (!selected) return;
    setCurrentBurrito(selected);
    await postEmpty(`/api/app-state/current-project/${selected[0]}`);
  };

  return (
    filteredSummary && (
      <FormControl size="small" sx={{ minWidth: 160 }}>
        <InputLabel id="burrito-select-label">Burrito</InputLabel>
        <Select
          labelId="burrito-select-label"
          label="Burrito"
          value={currentBurrito ? currentBurrito[0] : ""}
          onChange={handleChange}
        >
          {filteredSummary.map(([bName]) => (
            <MenuItem key={bName} value={bName}>
              {bName}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    )
  );
}
