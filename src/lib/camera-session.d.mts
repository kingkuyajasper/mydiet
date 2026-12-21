export type CameraRequestGate = {
  begin(): number;
  invalidate(): number;
  isCurrent(token: number): boolean;
};
export function createCameraRequestGate(): CameraRequestGate;
export function stopMediaStream(stream: Pick<MediaStream, 'getTracks'> | null | undefined): number;
