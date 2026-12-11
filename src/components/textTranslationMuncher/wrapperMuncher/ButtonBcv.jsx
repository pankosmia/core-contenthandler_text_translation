import { bcvContext, debugContext } from "pankosmia-rcl";
import { useContext } from "react";
import { postEmpty } from "pankosmia-lib/http";
import { Button, Typography } from "@mui/material";

const formatRange = (start, end) =>
  end && end !== start ? `${start}-${end}` : `${start}`;

export default function ButtonBcv({ bookCode, chapter, verseStart, verseEnd }) {
  const { bcvRef, systemBcv } = useContext(bcvContext);
  const { debugRef } = useContext(debugContext);

  // Prefer systemBcv (state, re-renders when it changes); bcvRef is the fallback
  const bcv = systemBcv ?? bcvRef?.current;

  return (
    <>
      <Button
        sx={{ height: 40 }}
        variant="contained"
        disabled={!bookCode}
        onClick={() =>
          postEmpty(
            `/api/navigation/bcv/${bookCode}/${chapter}/${verseStart}/${verseEnd}`,
            debugRef.current,
          )
        }
      >
        Go to {bookCode} {chapter}:{formatRange(verseStart, verseEnd)}
      </Button>

      <Typography>
        Current BCV is :{" "}
        {bcv?.bookCode
          ? `${bcv.bookCode} ${bcv.chapterNum}:${formatRange(bcv.verseNum, bcv.endVerseNum)}`
          : "—"}
      </Typography>
    </>
  );
}
