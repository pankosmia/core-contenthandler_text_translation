import KeyboardArrowLeftIcon from "@mui/icons-material/KeyboardArrowLeft";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import { Box, IconButton, MenuItem, TextField } from "@mui/material";
import { ButtonGroup } from "@mui/material";

function ChapterPickerNavigation({
  repoMetadata,
  chapterNumbers,
  findFirstVerse,
  systemBcv,
  bcvRef,
  debugRef,
  currentProjectRef,
}) {
  // Prefer systemBcv (state); bcvRef is only a fallback
  const bcv = systemBcv ?? bcvRef?.current;
  const currentBook = bcv?.bookCode;

  // USFM chapters may be strings ("3") and the bcv a number (3): compare as strings
  const chapters = chapterNumbers.map(String);
  const currentChapter = bcv?.chapterNum != null ? String(bcv.chapterNum) : "";
  const currentPosition = chapters.indexOf(currentChapter);

  // Already in the metadata: no need to fetch it again
  const isRtl = repoMetadata?.script_direction?.toLowerCase() === "rtl";
  const PrevIcon = isRtl ? KeyboardArrowRightIcon : KeyboardArrowLeftIcon;
  const NextIcon = isRtl ? KeyboardArrowLeftIcon : KeyboardArrowRightIcon;

  // Only user actions move the bcv
  const goToChapter = (index) => {
    if (
      index < 0 ||
      index >= chapterNumbers.length ||
      index === currentPosition
    )
      return;
    findFirstVerse(
      chapterNumbers[index],
      currentProjectRef.current,
      debugRef.current,
      currentBook,
    );
  };

  return (
    <Box
      sx={{ display: "flex", justifyContent: "center", alignItems: "center" }}
    >
      <ButtonGroup>
        <IconButton
          disabled={currentPosition < 1}
          onClick={() => goToChapter(currentPosition - 1)}
        >
          <PrevIcon fontSize="small" />
        </IconButton>
      </ButtonGroup>

      <TextField
        label={`Ch`}
        select
        size="small"
        // "" while the bcv's chapter isn't in the list (avoids MUI's out-of-range warning)
        value={chapters.includes(currentChapter) ? currentChapter : ""}
        onChange={(e) => goToChapter(chapters.indexOf(e.target.value))}
      >
        {chapters.map((chapter) => (
          <MenuItem
            key={chapter}
            value={chapter}
            sx={{ maxHeight: "3rem", height: "2rem" }}
          >
            {chapter}
          </MenuItem>
        ))}
      </TextField>

      <ButtonGroup>
        <IconButton
          disabled={
            currentPosition < 0 || currentPosition >= chapterNumbers.length - 1
          }
          onClick={() => goToChapter(currentPosition + 1)}
        >
          <NextIcon fontSize="small" />
        </IconButton>
      </ButtonGroup>
    </Box>
  );
}

export default ChapterPickerNavigation;
