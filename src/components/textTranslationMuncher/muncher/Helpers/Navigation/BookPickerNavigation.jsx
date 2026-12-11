import React, { useState, useEffect } from "react";
import { Box, MenuItem, TextField } from "@mui/material";
import { getJson } from "pankosmia-lib/http";
import { doI18n } from "pankosmia-lib/i18n";

/**
 * Shows the bcv's book and lets the user pick another one.
 * It never changes the book or chapter by itself: the navigation decides defaults.
 *
 * Optional:
 *   systemBcv  bcv as state (re-renders when it changes); bcvRef is the fallback
 *   bookCodes  the project's books if the parent already has them (metadata.book_codes);
 *              without it, they are fetched from the current project's metadata
 */
function BookPickerNavigation({
  setFirstChapter,
  bcvRef,
  systemBcv,
  bookCodes,
  debugRef,
  i18nRef,
  currentProjectRef,
  disable = false,
}) {
  const [fetchedBooks, setFetchedBooks] = useState([]);

  const contentBooks = Array.isArray(bookCodes) ? bookCodes : fetchedBooks;
  const currentBook = systemBcv?.bookCode ?? bcvRef?.current?.bookCode ?? "";

  useEffect(() => {
    if (Array.isArray(bookCodes)) return; // already given by the parent
    let cancelled = false;

    const getProjectBooks = async () => {
      if (!currentProjectRef?.current) return;
      const projectPath = `${currentProjectRef.current.source}/${currentProjectRef.current.organization}/${currentProjectRef.current.project}`;
      const fullMetadataResponse = await getJson(
        `/api/burrito/metadata/summary/${projectPath}`,
        debugRef.current,
      );
      if (cancelled) return;
      if (fullMetadataResponse.ok) {
        setFetchedBooks(fullMetadataResponse.json.book_codes ?? []);
      }
    };

    getProjectBooks();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProjectRef?.current, bookCodes]);

  // Only a real user choice moves the bcv (to the first chapter of the chosen book)
  const handleChange = (event) => {
    const book = event.target.value;
    if (!book || book === currentBook) return;
    setFirstChapter(currentProjectRef.current, debugRef.current, book);
  };

  return (
    <Box sx={{ justifyContent: "space-between" }}>
      <div>
        <TextField
          disabled={disable}
          label={`${doI18n("pages:core-local-workspace:book", i18nRef.current)}`}
          fullWidth
          id="book-button"
          size="small"
          select
          // "" while the bcv's book isn't in the list (avoids MUI's out-of-range warning)
          value={contentBooks.includes(currentBook) ? currentBook : ""}
          onChange={handleChange}
        >
          {contentBooks.map((b) => (
            <MenuItem
              sx={{ maxHeight: "3rem", height: "2rem" }}
              value={b}
              key={b}
            >
              {doI18n(`scripture:books:${b}`, i18nRef.current)}
            </MenuItem>
          ))}
        </TextField>
      </div>
    </Box>
  );
}

export default BookPickerNavigation;
