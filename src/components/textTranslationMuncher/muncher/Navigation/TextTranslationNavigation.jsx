import { Grid } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { getText, postEmpty } from "pankosmia-lib/http";
import { doI18n } from "pankosmia-lib/i18n";
import { enqueueSnackbar } from "notistack";
import BookPickerNavigation from "../Helpers/Navigation/BookPickerNavigation";
import ChapterPickerNavigation from "../Helpers/Navigation/ChapterPickerNavigation";
import { getFirstChapterTextTranslation } from "../Helpers/FindFirst/findFirstChapter";
import { getFirstverseTextTranslation } from "../Helpers/FindFirst/findFirstVerse";
import usfm2draftJson from "../Helpers/usfmToDraft/usfm2draftJson";

// Time Spa needs to load the real bcv before we decide to fall back to the first book
const FALLBACK_DELAY_MS = 800;

export default function TextTranslationNavigation({
  metadata,
  systemBcv,
  currentBookCode,
  setCurrentBookCode,
  debugRef,
  i18nRef,
  currentProjectRef,
  bcvRef,
}) {
  const [chapterNumbers, setChapterNumbers] = useState([]);

  const localPath = metadata?.local_path;
  const bookCodes = Array.isArray(metadata?.book_codes)
    ? metadata.book_codes
    : null;
  const bookCodesKey = bookCodes ? bookCodes.join(",") : "";

  // Prefer systemBcv (state); bcvRef is only a fallback
  const bcv = systemBcv ?? bcvRef?.current;
  const bcvBookCode = bcv?.bookCode;
  const bcvChapter = bcv?.chapterNum;

  // Latest bcv book, readable from a timer
  const bcvBookCodeRef = useRef(bcvBookCode);
  bcvBookCodeRef.current = bcvBookCode;

  // Avoid repeating the same switch / the same error on re-renders
  const lastSwitchKeyRef = useRef(null);
  const lastErrorKeyRef = useRef(null);

  // Pick the book:
  //   bcv empty                     -> first book of the project
  //   bcv book in the project       -> that book
  //   bcv book NOT in the project   -> first book of the project (+ info message)
  useEffect(() => {
    if (!localPath) return;
    let cancelled = false;

    const hasList = !!bookCodes && bookCodes.length > 0;
    const isValid = (book) => !!book && (!hasList || bookCodes.includes(book));

    // --- bcv empty, or not in this project: go to the first book ---
    if (!isValid(bcvBookCode)) {
      if (!hasList) return; // no list: we can't know which book is first

      const firstBook = bookCodes[0];
      // Wait: on startup the bcv is often empty only until Spa has loaded it
      const timer = setTimeout(async () => {
        const latestBook = bcvBookCodeRef.current;
        if (cancelled || isValid(latestBook)) return; // a valid bcv arrived meanwhile

        const switchKey = `${localPath}:${latestBook ?? "empty"}->${firstBook}`;
        if (lastSwitchKeyRef.current === switchKey) return; // already switching
        lastSwitchKeyRef.current = switchKey;

        // Only tell the user when they were on a book that this project doesn't have
        if (latestBook) {
          enqueueSnackbar(
            doI18n(
              "pages:core-contenthandler_text_translation:book_not_in_project",
              i18nRef.current,
            )
              .replace("%previous%", latestBook)
              .replace("%next%", firstBook),
            { variant: "info" },
          );
        }

        // Spa updates systemBcv -> this effect runs again and loads firstBook
        await postEmpty(
          `/api/navigation/bcv/${firstBook}/1/1`,
          debugRef.current,
        );
      }, FALLBACK_DELAY_MS);

      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }

    // --- bcv book is in the project ---
    if (bcvBookCode === currentBookCode) return; // already loaded

    (async () => {
      const usfmResponse = await getText(
        `/api/burrito/ingredient/raw/${localPath}?ipath=${bcvBookCode}.usfm`,
        debugRef.current,
      );
      // A newer book/project was requested meanwhile: ignore this answer
      if (cancelled) return;

      if (!usfmResponse.ok) {
        const errorKey = `${localPath}/${bcvBookCode}`;
        if (lastErrorKeyRef.current !== errorKey) {
          lastErrorKeyRef.current = errorKey;
          enqueueSnackbar(
            `${doI18n("pages:core-contenthandler_text_translation:book_not_found", i18nRef.current)} (${bcvBookCode}, ${usfmResponse.status})`,
            { variant: "error" },
          );
        }
        return;
      }

      const usfmDraftJson = await usfm2draftJson(usfmResponse.text);
      if (cancelled) return;

      const newChapterNumbers = usfmDraftJson.blocks
        .filter((block) => block.type === "chapter")
        .map((block) => block.chapter);

      lastErrorKeyRef.current = null;
      lastSwitchKeyRef.current = null;
      // Same batch: chapterNumbers always match currentBookCode
      setChapterNumbers(newChapterNumbers);
      setCurrentBookCode(bcvBookCode);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bcvBookCode, localPath, bookCodesKey, currentBookCode]);

  // The bcv chapter doesn't exist in this book (e.g. ch 20 in a 16-chapter book): go to its first chapter
  useEffect(() => {
    if (!chapterNumbers.length || !bcvChapter) return;
    if (bcvBookCode !== currentBookCode) return; // chapters belong to another book
    const chapters = chapterNumbers.map(Number);
    if (chapters.includes(Number(bcvChapter))) return;
    postEmpty(
      `/api/navigation/bcv/${currentBookCode}/${chapters[0]}/1`,
      debugRef.current,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterNumbers, currentBookCode, bcvBookCode, bcvChapter]);

  return (
    <Grid sx={{ display: "flex", backgroundColor: "white" }} gap={1}>
      <BookPickerNavigation
        setFirstChapter={getFirstChapterTextTranslation}
        bookCodes={bookCodes}
        systemBcv={systemBcv}
        bcvRef={bcvRef}
        debugRef={debugRef}
        i18nRef={i18nRef}
        currentProjectRef={currentProjectRef}
      />
      <ChapterPickerNavigation
        chapterNumbers={chapterNumbers}
        repoMetadata={metadata}
        findFirstVerse={getFirstverseTextTranslation}
        systemBcv={systemBcv}
        bcvRef={bcvRef}
        debugRef={debugRef}
        currentProjectRef={currentProjectRef}
      />
    </Grid>
  );
}
