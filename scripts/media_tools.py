#!/usr/bin/env python3
"""
MotionFoundry Creative Media Analysis Helper
Uses installed PyMediaInfo, OpenCV (headless), PySceneDetect, OpenTimelineIO, and imageio-ffmpeg.
Outputs JSON to stdout.
"""
import sys
import os
import json


def inspect_toolchain():
    info = {
        "python": sys.version.split()[0],
        "tools": {}
    }
    try:
        import cv2
        info["tools"]["opencv"] = {"installed": True, "version": cv2.__version__}
    except Exception as e:
        info["tools"]["opencv"] = {"installed": False, "error": str(e)}

    try:
        import scenedetect
        info["tools"]["scenedetect"] = {"installed": True, "version": scenedetect.__version__}
    except Exception as e:
        info["tools"]["scenedetect"] = {"installed": False, "error": str(e)}

    try:
        import opentimelineio as otio
        info["tools"]["opentimelineio"] = {"installed": True, "version": otio.__version__}
    except Exception as e:
        info["tools"]["opentimelineio"] = {"installed": False, "error": str(e)}

    try:
        import pymediainfo
        info["tools"]["pymediainfo"] = {"installed": True, "version": getattr(pymediainfo, "__version__", "installed")}
    except Exception as e:
        info["tools"]["pymediainfo"] = {"installed": False, "error": str(e)}

    try:
        import imageio_ffmpeg
        exe = imageio_ffmpeg.get_ffmpeg_exe()
        info["tools"]["ffmpeg"] = {"installed": True, "binary": exe, "version": imageio_ffmpeg.get_ffmpeg_version()}
    except Exception as e:
        info["tools"]["ffmpeg"] = {"installed": False, "error": str(e)}

    return info


def mediainfo_report(file_path):
    from pymediainfo import MediaInfo
    mi = MediaInfo.parse(file_path)
    tracks = []
    for t in mi.tracks:
        d = t.to_data()
        tracks.append({
            "track_type": d.get("track_type"),
            "format": d.get("format"),
            "format_profile": d.get("format_profile"),
            "codec_id": d.get("codec_id"),
            "duration_ms": d.get("duration"),
            "bit_rate": d.get("bit_rate") or d.get("overall_bit_rate"),
            "width": d.get("width"),
            "height": d.get("height"),
            "frame_rate": d.get("frame_rate"),
            "frame_count": d.get("frame_count"),
            "color_space": d.get("color_space"),
            "bit_depth": d.get("bit_depth"),
            "channels": d.get("channel_s"),
            "sampling_rate": d.get("sampling_rate")
        })
    return {"file": os.path.basename(file_path), "tracks": tracks}


def detect_scenes_and_export_otio(file_path, otio_out_path=None):
    from scenedetect import open_video, SceneManager
    from scenedetect.detectors import ContentDetector
    import opentimelineio as otio

    video = open_video(file_path)
    fps = float(video.frame_rate or 24.0)
    scene_manager = SceneManager()
    scene_manager.add_detector(ContentDetector(threshold=27.0))
    scene_manager.detect_scenes(video=video)
    scene_list = scene_manager.get_scene_list()

    scenes = []
    timeline = otio.schema.Timeline(name=f"{os.path.basename(file_path)} — Detected Cuts")
    track = otio.schema.Track(name="Video Cuts", kind=otio.schema.TrackKind.Video)
    timeline.tracks.append(track)

    if not scene_list:
        total_frames = int(video.duration.frame_num) if video.duration else 0
        end_sec = float(video.duration.seconds) if video.duration else 0.0
        scenes.append({
            "index": 1,
            "start_timecode": "00:00:00.000",
            "end_timecode": video.duration.get_timecode() if video.duration else "00:00:00.000",
            "start_seconds": 0.0,
            "end_seconds": round(end_sec, 3),
            "duration_seconds": round(end_sec, 3),
            "start_frame": 0,
            "end_frame": total_frames
        })
        if total_frames > 0:
            clip = otio.schema.Clip(
                name="Scene 01",
                media_reference=otio.schema.ExternalReference(target_url=os.path.basename(file_path)),
                source_range=otio.opentime.TimeRange(
                    start_time=otio.opentime.RationalTime(0, fps),
                    duration=otio.opentime.RationalTime(total_frames, fps)
                )
            )
            track.append(clip)
    else:
        for idx, (start_tc, end_tc) in enumerate(scene_list, start=1):
            s_sec = float(start_tc.seconds)
            e_sec = float(end_tc.seconds)
            s_frame = int(start_tc.frame_num)
            e_frame = int(end_tc.frame_num)
            dur_frames = max(1, e_frame - s_frame)
            scenes.append({
                "index": idx,
                "start_timecode": start_tc.get_timecode(),
                "end_timecode": end_tc.get_timecode(),
                "start_seconds": round(s_sec, 3),
                "end_seconds": round(e_sec, 3),
                "duration_seconds": round(e_sec - s_sec, 3),
                "start_frame": s_frame,
                "end_frame": e_frame
            })
            clip = otio.schema.Clip(
                name=f"Scene {idx:02d}",
                media_reference=otio.schema.ExternalReference(target_url=os.path.basename(file_path)),
                source_range=otio.opentime.TimeRange(
                    start_time=otio.opentime.RationalTime(s_frame, fps),
                    duration=otio.opentime.RationalTime(dur_frames, fps)
                )
            )
            track.append(clip)

    saved_otio = None
    if otio_out_path:
        os.makedirs(os.path.dirname(otio_out_path), exist_ok=True)
        otio.adapters.write_to_file(timeline, otio_out_path)
        saved_otio = otio_out_path

    return {
        "file": os.path.basename(file_path),
        "fps": round(fps, 3),
        "scene_count": len(scenes),
        "scenes": scenes,
        "otio_saved_to": saved_otio
    }


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Missing command"}))
        sys.exit(1)

    cmd = sys.argv[1]
    try:
        if cmd == "status":
            print(json.dumps(inspect_toolchain()))
        elif cmd == "mediainfo":
            print(json.dumps(mediainfo_report(sys.argv[2])))
        elif cmd == "scenes":
            out_otio = sys.argv[3] if len(sys.argv) > 3 else None
            print(json.dumps(detect_scenes_and_export_otio(sys.argv[2], out_otio)))
        else:
            print(json.dumps({"error": f"Unknown command: {cmd}"}))
            sys.exit(1)
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
