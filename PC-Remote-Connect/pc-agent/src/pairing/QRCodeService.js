import QRCode from 'qrcode';

/**
 * Render pairing payloads into Data URL (for PC Agent web UI) and compact ASCII text (for terminal).
 */
export async function generatePairingQRCode(qrPayload) {
  const serialized = JSON.stringify(qrPayload);

  const [dataUrl, terminalText] = await Promise.all([
    QRCode.toDataURL(serialized, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 240,
      color: {
        dark: '#0B1020',
        light: '#FFFFFF',
      },
    }),
    QRCode.toString(serialized, {
      type: 'terminal',
      small: true,
    }),
  ]);

  return {
    serialized,
    dataUrl,
    terminalText,
  };
}
