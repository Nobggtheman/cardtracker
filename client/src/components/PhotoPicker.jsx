import { useEffect, useState } from 'react';
import { fileSize, shrinkPhoto } from '../photo.js';

// Photo preview with "Take photo" / "Choose photo" buttons. Shrinks the photo
// before handing it to onChange(file). `current` is the saved photo's URL.
export default function PhotoPicker({ current, onChange, onBusy, shape = 'card' }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(current);
  const [preparing, setPreparing] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => setPreview(current), [current]);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function pick(e) {
    const picked = e.target.files[0];
    e.target.value = '';
    if (!picked) return;
    setPreparing(true);
    onBusy?.(true);
    try {
      const small = await shrinkPhoto(picked);
      setFile(small);
      onChange(small);
      setNote(small === picked ? `Photo: ${fileSize(picked.size)}` : `Photo shrunk from ${fileSize(picked.size)} to ${fileSize(small.size)}`);
    } finally {
      setPreparing(false);
      onBusy?.(false);
    }
  }

  return (
    <>
      <div className={`photo-drop ${shape}${preview ? ' has-photo' : ''}`}>
        {preview ? <img src={preview} alt="" /> : <span>{preparing ? 'Preparing photo…' : 'No photo yet'}</span>}
      </div>
      <div className="photo-buttons">
        <label className="button">
          📷 Take photo
          <input type="file" accept="image/*" capture="environment" hidden onChange={pick} />
        </label>
        <label className="button">
          Choose photo
          <input type="file" accept="image/*" hidden onChange={pick} />
        </label>
      </div>
      {note && <span className="muted small">{note}</span>}
    </>
  );
}
