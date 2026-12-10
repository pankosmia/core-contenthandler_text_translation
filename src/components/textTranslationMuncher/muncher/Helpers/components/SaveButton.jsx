import { IconButton } from "@mui/material";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";

/**
 * Presentational save button.
 * Usable inside the editor or anywhere in a consumer app:
 *   <SaveButton onClick={() => editorRef.current?.save()} disabled={!modified} />
 */
function SaveButton({ onClick, disabled = false, ...props }) {
  return (
    <IconButton
      onClick={() => {
        onClick?.();
      }}
      disabled={disabled}
      {...props}
    >
      <SaveOutlinedIcon />
    </IconButton>
  );
}

export default SaveButton;
