import { useEffect, useState } from "react";
import usfm2draftJson from "../Helpers/usfmToDraft/usfm2draftJson";
import usfm2viewerJson from "../Helpers/usfmToDraft/usfm2viewerJson";
import filterByChapter from "../Helpers/usfmToDraft/filterByChapter";
import ViewableBible from "../Helpers/components/ViewableBible";

import { getText } from "pankosmia-lib/http";
import "./TextTranslationViewerMuncher.css";
import TextDir from "../Helpers/TextDir";
import CircularProgress from "@mui/material/CircularProgress";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { doI18n } from "pankosmia-lib/i18n";

// How long to wait for the navigation to switch to a valid book before saying "not found"
const WAITING_GRACE_MS = 1500;

const boxSx = {
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  width: "100%",
  minHeight: "150px",
  flexShrink: 0,
};

function TextTranslationViewerMuncher({
  metadata,
  debugRef,
  systemBcv,
  bcvRef, // optional fallback when systemBcv isn't passed
  word,
  snippet,
  i18nRef,
}) {
  const [bookData, setBookData] = useState(null);
  const [viewerData, setViewerData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [bookLoadError, setBookLoadError] = useState(null);
  const [waitingTooLong, setWaitingTooLong] = useState(false);
  const [textDir, setTextDir] = useState(
    metadata?.script_direction
      ? metadata.script_direction.toLowerCase()
      : undefined,
  );

  const sbScriptDir = metadata?.script_direction
    ? metadata.script_direction.toLowerCase()
    : undefined;
  const sbScriptDirSet = sbScriptDir === "ltr" || sbScriptDir === "rtl";

  // Prefer systemBcv (state); bcvRef is only a fallback
  const bcv = systemBcv ?? bcvRef?.current;
  const bookCode = bcv?.bookCode;
  const localPath = metadata?.local_path;
  const bookCodes = Array.isArray(metadata?.book_codes)
    ? metadata.book_codes
    : null;
  // The bcv is global: it can point to a book this project doesn't have
  const bookInProject =
    !!bookCode && (!bookCodes || bookCodes.includes(bookCode));

  useEffect(() => {
    if (!localPath || !bookInProject) {
      // Usually transient: the navigation is about to switch to a valid book
      setIsLoading(true);
      setViewerData(null);
      setBookLoadError(null);
      setWaitingTooLong(false);
      const timer = setTimeout(() => setWaitingTooLong(true), WAITING_GRACE_MS);
      return () => clearTimeout(timer);
    }

    let cancelled = false;
    setWaitingTooLong(false);

    const getUsfm = async () => {
      setIsLoading(true);
      setViewerData(null);
      setBookLoadError(null);
      const usfmResponse = await getText(
        `/api/burrito/ingredient/raw/${localPath}?ipath=${bookCode}.usfm`,
        debugRef.current,
      );
      // Another book/project was requested meanwhile: ignore this answer
      if (cancelled) return;

      if (usfmResponse.ok) {
        const draft = await usfm2draftJson(usfmResponse.text);
        const viewer = await usfm2viewerJson(usfmResponse.text);
        const dir = !sbScriptDirSet
          ? await TextDir(usfmResponse.text, "usfm")
          : null;
        if (cancelled) return;
        setBookData(draft);
        setViewerData(viewer);
        if (dir) setTextDir(dir);
      } else {
        setBookLoadError(usfmResponse.status);
        console.error("usfmResponse failed");
      }
      setIsLoading(false);
    };

    getUsfm();
    return () => {
      cancelled = true;
    };
  }, [debugRef, bookCode, localPath, sbScriptDirSet, bookInProject]);

  const chapterData = viewerData
    ? filterByChapter(viewerData, bcv?.chapterNum)
    : { blocks: [] };

  // Still no valid book after the grace period: this project really doesn't have it
  if (!bookInProject && waitingTooLong) {
    return (
      <Box sx={boxSx}>
        <Typography>
          {doI18n(
            "pages:core-contenthandler_text_translation:book_not_found",
            i18nRef.current,
          )}
        </Typography>
      </Box>
    );
  }

  if (isLoading) {
    return (
      <Box sx={boxSx}>
        <CircularProgress size={40} />
      </Box>
    );
  }
  if (bookLoadError !== null) {
    return (
      <Box sx={boxSx}>
        <Typography>
          {doI18n(
            "pages:core-contenthandler_text_translation:book_not_found",
            i18nRef.current,
          )}
        </Typography>
      </Box>
    );
  }
  if (chapterData.blocks.length === 0) {
    return (
      <Box sx={boxSx}>
        <Typography>
          {doI18n(
            "pages:core-contenthandler_text_translation:book_not_found_verse",
            i18nRef.current,
          )}
        </Typography>
      </Box>
    );
  }

  // If SB does not specify direction then it is set here, otherwise it has already been set per SB in WorkspaceCard
  return (
    <ViewableBible
      chapterJson={chapterData}
      dir={!sbScriptDirSet ? textDir : undefined}
      systemBcv={systemBcv ?? bcv}
      word={word}
      snippet={snippet}
    />
  );
}
export default TextTranslationViewerMuncher;
