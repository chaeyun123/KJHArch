// 서버와 브라우저가 함께 쓰는 데이터 모양

export interface Folder {
  id: string;
  name: string;
  createdTime: string;
}

export interface Photo {
  id: string;
  name: string;
  mimeType: string;
  isVideo: boolean;
  folderId: string | null;
  size: number | null;
  /** 드라이브에 올라간 시각 (ISO, UTC) */
  createdTime: string;
  modifiedTime: string;
  /** 사진 속 촬영 시각. EXIF 그대로의 현지 시각 "YYYY-MM-DDTHH:mm:ss" (시간대 없음) */
  takenTime: string | null;
  /** 촬영일을 관리자가 직접 입력했는지 (사진에 촬영일 정보가 없을 때만 입력 가능) */
  takenEdited: boolean;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  camera: string | null;
  lens: string | null;
  exposureTime: number | null;
  aperture: number | null;
  focalLength: number | null;
  iso: number | null;
  flash: boolean | null;
  hasThumbnail: boolean;
  description: string;
  tags: string[];
  liked: boolean;
}

export interface Library {
  rootId: string;
  folders: Folder[];
  photos: Photo[];
}
