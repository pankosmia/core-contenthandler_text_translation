import { postJson } from "pankosmia-lib/http";
import { draftJson2usfm } from "pankosmia-usfm-editor-utils/serialize";

/**
 * Serializes the draft JSON to USFM and writes it to the burrito.
 * Pure helper: no React, no snackbar. Returns the http response.
 */
export default async function saveScripture({
  localPath,
  bookCode,
  scriptureJson,
  debug,
}) {
  const usfm = draftJson2usfm(scriptureJson);
  return postJson(
    `/api/burrito/ingredient/raw/${localPath}?ipath=${bookCode}.usfm`,
    JSON.stringify({ payload: usfm }),
    debug,
  );
}
