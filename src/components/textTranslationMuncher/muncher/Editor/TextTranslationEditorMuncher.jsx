import "./TextTranslationEditorMuncher.css";
import {
  Box,
  CircularProgress,
  Typography,
  Alert,
  Snackbar,
} from "@mui/material";
import {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  forwardRef,
  useImperativeHandle,
} from "react";
import { enqueueSnackbar } from "notistack";
import usfm2draftJson from "../Helpers/usfmToDraft/usfm2draftJson";
import filterByChapter from "../Helpers/usfmToDraft/filterByChapter";
import TextDir from "../Helpers/TextDir";
import ExtractJsonValues from "../Helpers/ExtractJsonValues";
import saveScripture from "../Helpers/saveScripture";
import md5sum from "md5";
import EditorTools from "../Helpers/components/EditorTools";
import EditableBible from "../Helpers/components/EditableBible";
import { doI18n } from "pankosmia-lib/i18n";
import { getText } from "pankosmia-lib/http";

const getContentText = (json) => ExtractJsonValues(json, ["content"]).join("");

const stripPrepopulated = (text, contents) =>
  contents.reduce(
    (acc, content) => (content ? acc.replace(content, "") : acc),
    text,
  );

/**
 * Ref API (optional):
 *   ref.current.save()             -> Promise<boolean>
 *   ref.current.getScriptureJson() -> current draft JSON of the loaded book
 *   ref.current.isModified()       -> boolean
 *
 * New optional props:
 *   showSaveButton   (default true)  render the built-in save button
 *   onModifiedChange (bool) => void  called when the saved/modified state flips
 */
const TextTranslationEditorMuncher = forwardRef(
  function TextTranslationEditorMuncher(
    {
      metadata,
      systemBcv,
      debugRef,
      i18nRef,
      product,
      typographyRef,
      currentProjectRef,
      bcvRef,
      navigation = true,
      showSaveButton = true,
      onModifiedChange,
    },
    ref,
  ) {
    const [showPrintAlert, setShowPrintAlert] = useState(false);
    const [error, setError] = useState(false);
    const [scriptureJson, setScriptureJson] = useState({
      headers: {},
      blocks: [],
    });
    const [chapterJson, setChapterJson] = useState(null);
    // null = nothing loaded yet (so the editor is not "modified" before loading)
    const [md5sumScriptureJson, setMd5sumScriptureJson] = useState(null);
    const [currentBookCode, setCurrentBookCode] = useState("zzz");
    const [idRemContents, setIdRemContents] = useState([]);
    const [textDir, setTextDir] = useState(
      metadata?.script_direction
        ? metadata.script_direction.toLowerCase()
        : undefined,
    );

    const sbScriptDir = metadata?.script_direction
      ? metadata.script_direction.toLowerCase()
      : undefined;
    const sbScriptDirSet = sbScriptDir === "ltr" || sbScriptDir === "rtl";

    // Own load tracking: currentBookCode is only updated when the navigation is rendered
    const loadedBookRef = useRef(null);
    const localPath = metadata?.local_path;

    // Where the content currently in scriptureJson comes from (used for saving)
    const loadedSourceRef = useRef(null);
    // Always the latest content, so save() never uses a stale closure
    const scriptureRef = useRef(scriptureJson);
    scriptureRef.current = scriptureJson;
    const savingRef = useRef(false);
    const editorContainerRef = useRef(null);
    const isModified = useMemo(
      () =>
        md5sumScriptureJson !== null &&
        md5sum(JSON.stringify(scriptureJson)) !== md5sumScriptureJson,
      [scriptureJson, md5sumScriptureJson],
    );
    const isModifiedRef = useRef(isModified);
    isModifiedRef.current = isModified;

    // Keep the latest callback without re-running effects when the consumer passes an inline function
    const onModifiedChangeRef = useRef(onModifiedChange);
    onModifiedChangeRef.current = onModifiedChange;

    // Notify the consumer when the saved/modified state flips
    useEffect(() => {
      onModifiedChangeRef.current?.(isModified);
    }, [isModified]);

    // Set up 'are you sure you want to leave page' for Electron
    useEffect(() => {
      if (window.electronAPI) {
        window.electronAPI.setCanClose(!isModified);
      }
    }, [isModified]);

    // On unmount: nothing left to protect
    useEffect(
      () => () => {
        window.electronAPI?.setCanClose(true);
        onModifiedChangeRef.current?.(false);
      },
      [],
    );

    const bookCodes = Array.isArray(metadata?.book_codes)
      ? metadata.book_codes
      : null;
    const bcvBookCode = systemBcv?.bookCode;
    // The bcv is global: wait for the navigation to pick a book this project has
    const bookInProject =
      !!bcvBookCode && (!bookCodes || bookCodes.includes(bcvBookCode));

    // Get whole book content
    useEffect(() => {
      if (!localPath || !bookInProject) return; // spinner until a valid book
      const bookKey = `${localPath}/${bcvBookCode}`;
      if (loadedBookRef.current !== bookKey) {
        loadedBookRef.current = bookKey;
        const doScriptureJson = async () => {
          try {
            setChapterJson(null);

            const usfmResponse = await getText(
              `/api/burrito/ingredient/raw/${localPath}?ipath=${bcvBookCode}.usfm`,
              debugRef.current,
            );

            // The user navigated to another book while this one was loading
            if (loadedBookRef.current !== bookKey) return;

            if (!usfmResponse.ok) {
              console.error("Failed to get USFM:", usfmResponse);
              loadedBookRef.current = null;
              return;
            }
            console.log(usfmResponse.text);
            const usfmDraftJson = await usfm2draftJson(usfmResponse.text);
            console.log(usfmDraftJson);
            if (loadedBookRef.current !== bookKey) return;

            if (!sbScriptDirSet) {
              const newIdRemContents = [
                ...usfmResponse.text.matchAll(/^\\(?:id|rem) ([^\r\n]*)/gm),
              ].map((match) => match[1]);
              setIdRemContents(newIdRemContents);
              console.log();
              const contentText = stripPrepopulated(
                getContentText(usfmDraftJson),
                newIdRemContents,
              );
              const dir = TextDir(contentText, "text");
              setTextDir(dir);
            }

            loadedSourceRef.current = {
              localPath,
              bookCode: bcvBookCode,
            };
            console.log(usfmDraftJson);
            setScriptureJson(usfmDraftJson);

            const hash = md5sum(JSON.stringify(usfmDraftJson));
            setMd5sumScriptureJson(hash);
          } catch (error) {
            console.error("Failed to load/parse USFM:", error);
            enqueueSnackbar(`${error}`, { variant: "error" });
            setError(true);
          }
        };

        doScriptureJson();
      }
    }, [debugRef, bcvBookCode, localPath, sbScriptDirSet, bookInProject]);
    useEffect(() => {
      if (scriptureJson && scriptureJson.blocks.length > 0) {
        setChapterJson(filterByChapter(scriptureJson, systemBcv.chapterNum));
      }
    }, [scriptureJson, systemBcv.chapterNum]);

    useEffect(() => {
      if (sbScriptDirSet) return;

      const contentText = stripPrepopulated(
        getContentText(scriptureJson),
        idRemContents,
      );

      const dir = TextDir(contentText, "text");
      if (textDir !== dir) {
        setTextDir(dir);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scriptureJson, sbScriptDirSet, idRemContents]);

    // Make sure the edit being typed has reached scriptureJson before reading it
    const flushPendingEdits = useCallback(async () => {
      const active = document.activeElement;
      if (active && editorContainerRef.current?.contains(active)) {
        active.blur(); // triggers EditableBible's commit-on-blur, if any
      }
      // let pending handlers / timers run and React re-render (scriptureRef is then up to date)
      await new Promise((resolve) =>
        requestAnimationFrame(() => setTimeout(resolve, 500)),
      );
    }, []);

    const save = useCallback(async () => {
      if (savingRef.current) return false;
      savingRef.current = true;
      try {
        await flushPendingEdits();

        const source = loadedSourceRef.current;
        if (!source) return false;
        const json = scriptureRef.current;

        const response = await saveScripture({
          localPath: source.localPath,
          bookCode: source.bookCode,
          scriptureJson: json,
          debug: debugRef.current,
        });

        if (response.ok) {
          enqueueSnackbar(
            `${doI18n("pages:core-local-workspace:saved", i18nRef.current)}`,
            { variant: "success" },
          );
          // Only mark as saved if the same book is still loaded
          if (loadedSourceRef.current === source) {
            setMd5sumScriptureJson(md5sum(JSON.stringify(json)));
          }
          return true;
        }

        enqueueSnackbar(
          `${doI18n("pages:core-local-workspace:save_error", i18nRef.current)}: ${response.status}`,
          { variant: "error" },
        );
        return false;
      } catch (err) {
        enqueueSnackbar(
          `${doI18n("pages:core-local-workspace:save_error", i18nRef.current)}: ${err}`,
          { variant: "error" },
        );
        return false;
      } finally {
        savingRef.current = false;
      }
    }, [debugRef, i18nRef, flushPendingEdits]);
    useImperativeHandle(
      ref,
      () => ({
        save,
        getScriptureJson: () => scriptureRef.current,
        isModified: () => isModifiedRef.current,
      }),
      [save],
    );

    return (
      <>
        {!error ? (
          <>
            {navigation && (
              <EditorTools
                metadata={metadata}
                isModified={isModified}
                onSave={save}
                showSaveButton={showSaveButton}
                currentBookCode={currentBookCode}
                setCurrentBookCode={setCurrentBookCode}
                product={product}
                systemBcv={systemBcv}
                debugRef={debugRef}
                setShowPrintAlert={setShowPrintAlert}
                i18nRef={i18nRef}
                typographyRef={typographyRef}
                currentProjectRef={currentProjectRef}
                bcvRef={bcvRef}
              />
            )}

            <Box
              ref={editorContainerRef}
              dir={!sbScriptDirSet ? textDir : undefined}
            >
              {chapterJson ? (
                <EditableBible
                  scriptDir={sbScriptDirSet ? textDir : undefined}
                  chapterJson={chapterJson}
                  scriptureJson={scriptureJson}
                  setScriptureJson={setScriptureJson}
                  key={`${systemBcv.bookCode}-${systemBcv.chapterNum}`}
                  systemBcv={systemBcv}
                  debugRef={debugRef}
                  i18nRef={i18nRef}
                />
              ) : (
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    width: "100%",
                    minHeight: "150px",
                  }}
                >
                  <CircularProgress size={40} />
                </Box>
              )}
            </Box>
            {showPrintAlert && (
              <Snackbar
                open={showPrintAlert}
                autoHideDuration={5000}
                onClose={() => setShowPrintAlert(false)}
              >
                <Alert severity="error">
                  {" "}
                  {doI18n(
                    `pages:core-contenthandler_text_translation:unsaved_changes`,
                    i18nRef.current,
                  )}
                </Alert>
              </Snackbar>
            )}
          </>
        ) : (
          <Typography>
            {doI18n(`pages:core-local-workspace:usfm_error`, i18nRef.current)}
          </Typography>
        )}
      </>
    );
  },
);

export default TextTranslationEditorMuncher;
