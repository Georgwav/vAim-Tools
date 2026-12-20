/** T6 Viewer: Canvas2D minimap clip viewer (v1). Data only via ClipTrack contracts. */
export { worldToMap, viewDir, fitTransform, type MapPoint } from "./minimap.js";
export { TrackIndex, rayError, floorIndex, type Pose } from "./interp.js";
export { Playback, type PlaybackOptions } from "./playback.js";
export { keyAction, type ViewerAction } from "./keys.js";
export { buildScene, errorText, fmtTime, type Scene, type SceneDot, type SceneTick, type SceneOptions } from "./scene.js";
export { drawScene, layout, timelineTime, COLORS, type Ctx2D, type Layout } from "./render.js";
export { ViewerPayload, MarkReviewedRequest, MarkReviewedReply, type ViewerHost } from "./payload.js";
export { cameraTurn, ORIGIN_M, PovMatch, PovSetup, toMap, WALL_M, wallTurn, type PovMark } from "./pov/scene.js";
