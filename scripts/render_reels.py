#!/usr/bin/env python3
"""
Streaming, low-memory (<120 MB RAM) renderer for two distinct 1080x1920 (9:16, 50fps, H.264 + AAC)
Instagram Reels / TikTok variations from the 4 uploaded Rank Industries clips in storage/videos/uploads/:
  - DSC_4255.MOV
  - DSC_4257.MOV
  - DSC_4266.MOV
  - DSC_4269.MOV

Also exports OpenTimelineIO (.otio) editorial timelines for both cuts into storage/projects/otio-timelines/.
"""

import os
import wave
import shutil
import subprocess
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont
import imageio_ffmpeg
import opentimelineio as otio

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
UPLOAD_DIR = os.path.join(REPO_ROOT, "storage", "videos", "uploads")
OUT_VIDEO_DIR = os.path.join(REPO_ROOT, "storage", "videos", "generated", "reels-rank-industries")
OUT_OTIO_DIR = os.path.join(REPO_ROOT, "storage", "projects", "otio-timelines")
TMP_DIR = "/tmp/reel_render_build"

os.makedirs(OUT_VIDEO_DIR, exist_ok=True)
os.makedirs(OUT_OTIO_DIR, exist_ok=True)
if os.path.exists(TMP_DIR):
    shutil.rmtree(TMP_DIR)
os.makedirs(TMP_DIR, exist_ok=True)

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
FPS = 50
W, H = 1080, 1920

FONT_DISPLAY = os.path.join(REPO_ROOT, "storage/skills/opencode--canvas-design/canvas-fonts/BigShoulders-Bold.ttf")
FONT_SANS_BOLD = os.path.join(REPO_ROOT, "storage/skills/opencode--canvas-design/canvas-fonts/BricolageGrotesque-Bold.ttf")
FONT_SANS_REG = os.path.join(REPO_ROOT, "storage/skills/opencode--canvas-design/canvas-fonts/BricolageGrotesque-Regular.ttf")


def load_font(path, size):
    return ImageFont.truetype(path, size)


def ease_out_cubic(x):
    x = max(0.0, min(1.0, x))
    return 1.0 - (1.0 - x) ** 3


def ease_in_out_cubic(x):
    x = max(0.0, min(1.0, x))
    return 4 * x * x * x if x < 0.5 else 1 - ((-2 * x + 2) ** 3) / 2


# Precompute lookup tables for fast, zero-allocation color grading
def build_lut(contrast=1.07, brightness=0.01, gain=1.0):
    x = np.arange(256, dtype=np.float32) / 255.0
    y = np.clip(((x - 0.5) * contrast + 0.5 + brightness) * gain, 0.0, 1.0)
    return (y * 255.0).astype(np.uint8)


LUT_PUNCHY_B = build_lut(1.08, 0.008, 0.995)
LUT_PUNCHY_G = build_lut(1.08, 0.008, 1.000)
LUT_PUNCHY_R = build_lut(1.08, 0.008, 1.018)

LUT_EDIT_B = build_lut(1.05, 0.012, 0.995)
LUT_EDIT_G = build_lut(1.05, 0.012, 1.008)
LUT_EDIT_R = build_lut(1.05, 0.012, 1.022)


def grade_frame_fast(bgr, mode="punchy"):
    out = np.empty_like(bgr)
    if mode == "punchy":
        out[:, :, 0] = cv2.LUT(bgr[:, :, 0], LUT_PUNCHY_B)
        out[:, :, 1] = cv2.LUT(bgr[:, :, 1], LUT_PUNCHY_G)
        out[:, :, 2] = cv2.LUT(bgr[:, :, 2], LUT_PUNCHY_R)
    else:
        out[:, :, 0] = cv2.LUT(bgr[:, :, 0], LUT_EDIT_B)
        out[:, :, 1] = cv2.LUT(bgr[:, :, 1], LUT_EDIT_G)
        out[:, :, 2] = cv2.LUT(bgr[:, :, 2], LUT_EDIT_R)
    blur = cv2.GaussianBlur(out, (0, 0), 1.1)
    return cv2.addWeighted(out, 1.16, blur, -0.16, 0)


def apply_crop_zoom(bgr, zoom=1.0, center_x=0.5, center_y=0.45):
    if zoom <= 1.001:
        return bgr
    cw = W / zoom
    ch = H / zoom
    x0 = max(0.0, min(W - cw, center_x * W - cw / 2.0))
    y0 = max(0.0, min(H - ch, center_y * H - ch / 2.0))
    M = np.array([[zoom, 0.0, -x0 * zoom], [0.0, zoom, -y0 * zoom]], dtype=np.float32)
    return cv2.warpAffine(bgr, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def composite_pil_roi(bgr, y0, y1, overlay_rgba):
    """Alpha-blends an RGBA Pillow image of size (W, y1 - y0) onto bgr[y0:y1] with minimal memory."""
    ov_np = np.asarray(overlay_rgba)
    alpha = ov_np[:, :, 3:4].astype(np.float32) * (1.0 / 255.0)
    roi = bgr[y0:y1]
    blended = roi.astype(np.float32) * (1.0 - alpha) + ov_np[:, :, [2, 1, 0]].astype(np.float32) * alpha
    bgr[y0:y1] = blended.astype(np.uint8)
    return bgr


class ClipFrameStreamer:
    """Streams rotated, graded, zoomed 1080x1920 frames one-by-one from source MOV."""
    def __init__(self, spec, grade_mode):
        self.spec = spec
        self.grade_mode = grade_mode
        self.src = os.path.join(UPLOAD_DIR, spec["file"])
        self.cap = cv2.VideoCapture(self.src)
        src_fps = self.cap.get(cv2.CAP_PROP_FPS) or 50.0
        f0 = int(round(spec["t_start"] * src_fps))
        self.total = int(round((spec["t_end"] - spec["t_start"]) * FPS))
        self.cap.set(cv2.CAP_PROP_POS_FRAMES, f0)
        self.idx = 0
        self.last_frame = None

    def next_frame(self):
        ok, fr = self.cap.read()
        if not ok:
            raw = self.last_frame.copy() if self.last_frame is not None else np.zeros((H, W, 3), dtype=np.uint8)
        else:
            raw = cv2.rotate(fr, cv2.ROTATE_90_COUNTERCLOCKWISE)
            self.last_frame = raw
        u = self.idx / max(1, self.total - 1)
        curve = ease_out_cubic(u) if self.grade_mode == "punchy" else ease_in_out_cubic(u)
        z = self.spec["zoom0"] + (self.spec["zoom1"] - self.spec["zoom0"]) * curve
        graded = grade_frame_fast(raw, mode=self.grade_mode)
        out = apply_crop_zoom(graded, zoom=z, center_x=0.50, center_y=self.spec["cy"])
        self.idx += 1
        return out

    def close(self):
        self.cap.release()


def extract_clean_voice_segment(filename, t_start, t_end, out_wav):
    src = os.path.join(UPLOAD_DIR, filename)
    dur = t_end - t_start
    fade_out_st = max(0.0, dur - 0.06)
    af = (
        f"highpass=f=85,lowpass=f=11000,"
        f"afftdn=nf=-38,"
        f"acompressor=threshold=-24dB:ratio=3:attack=8:release=120:makeup=4,"
        f"afade=t=in:st=0:d=0.04,afade=t=out:st={fade_out_st:.3f}:d=0.06"
    )
    subprocess.run([
        FFMPEG, "-y",
        "-ss", f"{t_start:.3f}", "-t", f"{dur:.3f}",
        "-i", src,
        "-vn", "-af", af,
        "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le",
        out_wav
    ], check=True, capture_output=True)


def load_wav_stereo(wav_path):
    with wave.open(wav_path, "rb") as wf:
        n = wf.getnframes()
        data = np.frombuffer(wf.readframes(n), dtype=np.int16).astype(np.float32) / 32768.0
        ch = wf.getnchannels()
        return data.reshape(-1, 2) if ch == 2 else np.column_stack([data, data])


def save_wav_stereo(wav_path, audio_stereo, sr=48000):
    clipped = np.clip(audio_stereo, -0.98, 0.98)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(wav_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def synth_music_bed(duration_sec, style="energetic", cut_times=None, sr=48000):
    n = int(round(duration_sec * sr))
    t = np.arange(n, dtype=np.float32) / sr
    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)

    if style == "energetic":
        bpm = 118.0
        beat_dur = 60.0 / bpm
        n_beats = int(duration_sec / beat_dur) + 1
        for b in range(n_beats):
            bt = b * beat_dur
            idx0 = int(bt * sr)
            k_len = int(0.18 * sr)
            if idx0 < n:
                end = min(n, idx0 + k_len)
                kt = np.arange(end - idx0, dtype=np.float32) / sr
                freq_env = 58.0 + 75.0 * np.exp(-kt * 38.0)
                phase = 2 * np.pi * np.cumsum(freq_env) / sr
                kick = 0.22 * np.sin(phase) * np.exp(-kt * 16.0)
                left[idx0:end] += kick
                right[idx0:end] += kick
            ht = bt + beat_dur * 0.5
            h0 = int(ht * sr)
            h_len = int(0.05 * sr)
            if h0 < n:
                end = min(n, h0 + h_len)
                ht_arr = np.arange(end - h0, dtype=np.float32) / sr
                rng = np.random.default_rng(1000 + b)
                hat = 0.035 * rng.standard_normal(end - h0).astype(np.float32) * np.exp(-ht_arr * 65.0)
                left[h0:end] += hat * 0.9
                right[h0:end] += hat * 1.1

        chords = [(174.61, 220.0, 261.63, 329.63), (146.83, 174.61, 220.0, 261.63)]
        for ci, freqs in enumerate(chords):
            seg_start = int((ci * duration_sec / 2.0) * sr)
            seg_end = n if ci == 1 else int((duration_sec / 2.0) * sr)
            st = np.arange(seg_end - seg_start, dtype=np.float32) / sr
            env = np.minimum(1.0, st / 0.25) * np.minimum(1.0, (st[-1] - st + 0.01) / 0.25)
            for fi, f in enumerate(freqs):
                tone = 0.022 * np.sin(2 * np.pi * f * st + fi * 0.4) * env
                left[seg_start:seg_end] += tone * (1.0 if fi % 2 == 0 else 0.75)
                right[seg_start:seg_end] += tone * (0.75 if fi % 2 == 0 else 1.0)

        for ct in (cut_times or []):
            c0 = max(0, int((ct - 0.09) * sr))
            c1 = min(n, int((ct + 0.11) * sr))
            if c1 > c0:
                wt = np.linspace(-1.0, 1.0, c1 - c0, dtype=np.float32)
                w_env = np.exp(-4.5 * wt * wt)
                rng = np.random.default_rng(int(ct * 100))
                noise = np.convolve(rng.standard_normal(c1 - c0).astype(np.float32), np.ones(14, dtype=np.float32) / 14.0, mode="same")
                left[c0:c1] += 0.09 * noise * w_env
                right[c0:c1] += 0.09 * noise * w_env
    else:
        bpm = 96.0
        beat_dur = 60.0 / bpm
        n_beats = int(duration_sec / beat_dur) + 1
        for b in range(n_beats):
            bt = b * beat_dur
            idx0 = int(bt * sr)
            k_len = int(0.22 * sr)
            if idx0 < n:
                end = min(n, idx0 + k_len)
                kt = np.arange(end - idx0, dtype=np.float32) / sr
                freq_env = 52.0 + 48.0 * np.exp(-kt * 28.0)
                phase = 2 * np.pi * np.cumsum(freq_env) / sr
                pulse = 0.14 * np.sin(phase) * np.exp(-kt * 13.0)
                left[idx0:end] += pulse
                right[idx0:end] += pulse

        for fi, f in enumerate([196.00, 246.94, 293.66, 369.99]):
            shimmer = 0.020 * np.sin(2 * np.pi * f * t) * (0.85 + 0.15 * np.sin(2 * np.pi * 0.4 * t + fi))
            left += shimmer * (1.0 if fi % 2 == 0 else 0.8)
            right += shimmer * (0.8 if fi % 2 == 0 else 1.0)

    fade_in = np.minimum(1.0, t / 0.25)
    fade_out = np.minimum(1.0, (duration_sec - t) / 0.45)
    bed = np.column_stack([left * fade_in * fade_out, right * fade_in * fade_out])
    return bed * 0.34


def export_otio_timeline(name, clips_spec, out_path):
    tl = otio.schema.Timeline(name=name)
    v_track = otio.schema.Track(name="V1 - 9:16 Vertical Reel", kind=otio.schema.TrackKind.Video)
    for idx, c in enumerate(clips_spec, start=1):
        dur_frames = int(round((c["t_end"] - c["t_start"]) * FPS))
        start_frames = int(round(c["t_start"] * FPS))
        sr = otio.opentime.TimeRange(
            start_time=otio.opentime.RationalTime(start_frames, FPS),
            duration=otio.opentime.RationalTime(dur_frames, FPS)
        )
        ref = otio.schema.ExternalReference(target_url=f"../../videos/uploads/{c['file']}")
        clip = otio.schema.Clip(name=f"{idx:02d}_{c['label']}", media_reference=ref, source_range=sr)
        clip.metadata["reel_caption"] = c.get("headline", "")
        clip.metadata["rotation"] = "90_CCW_to_1080x1920"
        v_track.append(clip)
    tl.tracks.append(v_track)
    otio.adapters.write_to_file(tl, out_path)


def stream_and_encode(clips, xfade_frames, grade_mode, whip_transition, music_style, ui_fn, out_mp4):
    counts = [int(round((c["t_end"] - c["t_start"]) * FPS)) for c in clips]
    total_frames = sum(counts) - xfade_frames * (len(clips) - 1)
    total_sec = total_frames / FPS

    # Compute frame windows per clip for UI caption timing
    clip_windows = []
    cur = 0
    for idx, cnt in enumerate(counts):
        if idx == 0:
            s_f = 0
            e_f = cnt - xfade_frames // 2
            cur = cnt - xfade_frames
        elif idx < len(counts) - 1:
            s_f = cur + xfade_frames // 2
            e_f = cur + cnt - xfade_frames // 2
            cur += cnt - xfade_frames
        else:
            s_f = cur + xfade_frames // 2
            e_f = total_frames
        clip_windows.append((s_f, e_f, clips[idx]))

    # Build master stereo audio first (tiny memory: ~4 MB total)
    sr = 48000
    seg_audios = []
    for idx, c in enumerate(clips):
        wp = os.path.join(TMP_DIR, f"seg_{os.path.basename(out_mp4)}_{idx}.wav")
        extract_clean_voice_segment(c["file"], c["t_start"], c["t_end"], wp)
        seg_audios.append(load_wav_stereo(wp))

    xfade_samples = int(round((xfade_frames / FPS) * sr))
    voice_track = seg_audios[0].copy()
    cut_times = []
    for idx in range(1, len(seg_audios)):
        nxt = seg_audios[idx]
        ov = min(xfade_samples, len(voice_track), len(nxt))
        cut_times.append((len(voice_track) - ov // 2) / sr)
        fade_a = np.cos(np.linspace(0, np.pi / 2, ov))[:, None]
        fade_b = np.sin(np.linspace(0, np.pi / 2, ov))[:, None]
        voice_track[-ov:] = voice_track[-ov:] * fade_a + nxt[:ov] * fade_b
        voice_track = np.vstack([voice_track, nxt[ov:]])

    target_samples = int(round(total_sec * sr))
    if len(voice_track) < target_samples:
        voice_track = np.vstack([voice_track, np.zeros((target_samples - len(voice_track), 2), dtype=np.float32)])
    else:
        voice_track = voice_track[:target_samples]

    bed = synth_music_bed(total_sec, style=music_style, cut_times=cut_times, sr=sr)
    mixed_audio = voice_track * 1.16 + bed
    wav_master = os.path.join(TMP_DIR, f"{os.path.basename(out_mp4)}.wav")
    save_wav_stereo(wav_master, mixed_audio, sr=sr)

    # Start FFmpeg encoder
    proc = subprocess.Popen([
        FFMPEG, "-y",
        "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-i", wav_master,
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
        "-profile:v", "high", "-level", "4.2",
        "-c:a", "aac", "-b:a", "192k",
        "-af", "loudnorm=I=-14:TP=-1.2:LRA=9",
        "-movflags", "+faststart",
        "-shortest",
        out_mp4
    ], stdin=subprocess.PIPE, stderr=subprocess.PIPE)

    # Stream clip-by-clip holding ONLY `xfade_frames` (~6-10 frames = ~50 MB max!) in buffer
    global_fi = 0
    tail_buf = []

    for idx, c in enumerate(clips):
        streamer = ClipFrameStreamer(c, grade_mode)
        cnt = counts[idx]
        is_last = (idx == len(clips) - 1)
        tail_keep = 0 if is_last else xfade_frames

        for local_i in range(cnt):
            fr = streamer.next_frame()
            if idx > 0 and local_i < xfade_frames:
                a_fr = tail_buf[local_i]
                b_fr = fr
                alpha = ease_in_out_cubic((local_i + 1) / (xfade_frames + 1))
                if whip_transition:
                    shift_a = int(-W * 0.08 * alpha)
                    shift_b = int(W * 0.08 * (1.0 - alpha))
                    wa = cv2.warpAffine(a_fr, np.float32([[1, 0, shift_a], [0, 1, 0]]), (W, H), borderMode=cv2.BORDER_REFLECT_101)
                    wb = cv2.warpAffine(b_fr, np.float32([[1, 0, shift_b], [0, 1, 0]]), (W, H), borderMode=cv2.BORDER_REFLECT_101)
                    out_bgr = cv2.addWeighted(wa, 1.0 - alpha, wb, alpha, 0)
                else:
                    out_bgr = cv2.addWeighted(a_fr, 1.0 - alpha, b_fr, alpha, 0)
                ui_fn(out_bgr, global_fi, total_frames, clip_windows)
                proc.stdin.write(out_bgr.tobytes())
                global_fi += 1
            elif local_i >= cnt - tail_keep:
                if local_i == cnt - tail_keep:
                    tail_buf = []
                tail_buf.append(fr)
            else:
                ui_fn(fr, global_fi, total_frames, clip_windows)
                proc.stdin.write(fr.tobytes())
                global_fi += 1
        streamer.close()

    proc.stdin.close()
    stderr_out = proc.stderr.read().decode("utf-8", errors="replace")
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"FFmpeg encode failed:\n{stderr_out[-1500:]}")
    return total_sec


def render_variation_a():
    clips = [
        {
            "file": "DSC_4269.MOV",
            "t_start": 3.45,
            "t_end": 6.45,
            "label": "Hook_Multipack_Reveal",
            "tag": "STOCK UP SMART",
            "headline": "PREMIUM THERMAL",
            "highlight": "PAPER ROLLS",
            "zoom0": 1.12,
            "zoom1": 1.02,
            "cy": 0.44
        },
        {
            "file": "DSC_4255.MOV",
            "t_start": 3.25,
            "t_end": 6.95,
            "label": "Single_Roll_And_Box",
            "tag": "CRISP · JAM-FREE PRINTS",
            "headline": "SINGLE ROLLS TO",
            "highlight": "FULL CARTONS",
            "zoom0": 1.02,
            "zoom1": 1.11,
            "cy": 0.45
        },
        {
            "file": "DSC_4257.MOV",
            "t_start": 3.80,
            "t_end": 6.00,
            "label": "POS_Ready_Quality",
            "tag": "BUILT FOR EVERY POS & ATM",
            "headline": "RELIABLE SUPPLY",
            "highlight": "EVERY SHIFT",
            "zoom0": 1.14,
            "zoom1": 1.06,
            "cy": 0.44
        },
        {
            "file": "DSC_4266.MOV",
            "t_start": 4.20,
            "t_end": 7.10,
            "label": "Bulk_Order_CTA",
            "tag": "RANK INDUSTRIES · DIRECT",
            "headline": "BULK ORDERS READY",
            "highlight": "DM OR CALL TODAY",
            "zoom0": 1.03,
            "zoom1": 1.12,
            "cy": 0.45
        }
    ]

    f_disp_lg = load_font(FONT_DISPLAY, 86)
    f_sans_tag = load_font(FONT_SANS_BOLD, 28)
    f_sans_top = load_font(FONT_SANS_BOLD, 26)
    f_cta_sm = load_font(FONT_SANS_REG, 27)

    # Pre-render static top brand pill once!
    top_ov = Image.new("RGBA", (W, 90), (0, 0, 0, 0))
    td = ImageDraw.Draw(top_ov)
    pill_w, pill_h = 376, 54
    px0 = (W - pill_w) // 2
    td.rounded_rectangle([px0, 12, px0 + pill_w, 12 + pill_h], radius=27, fill=(16, 16, 22, 198), outline=(255, 255, 255, 68), width=2)
    td.ellipse([px0 + 22, 30, px0 + 40, 48], fill=(236, 38, 138, 255))
    td.text((px0 + 54, 23), "RANK INDUSTRIES", font=f_sans_top, fill=(255, 255, 255, 245))

    # Precompute bottom gradient scrim (y=1260..1920 -> height 660)
    BOT_Y0 = 1260
    BOT_H = H - BOT_Y0
    scrim_base = Image.new("RGBA", (W, BOT_H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim_base)
    for gy in range(0, BOT_H, 4):
        a_g = int(148 * ((gy / BOT_H) ** 1.5))
        sd.rectangle([0, gy, W, gy + 4], fill=(10, 10, 14, a_g))

    def draw_ui_a(bgr, fi, total_frames, clip_windows):
        composite_pil_roi(bgr, 136, 226, top_ov)

        active_c = clip_windows[-1][2]
        s_cur, e_cur = 0, total_frames
        for s_f, e_f, c_info in clip_windows:
            if s_f <= fi < e_f:
                active_c = c_info
                s_cur, e_cur = s_f, e_f
                break

        elapsed = (fi - s_cur) / FPS
        rem = (e_cur - fi) / FPS
        enter = ease_out_cubic(min(1.0, elapsed / 0.24))
        exit_a = min(1.0, rem / 0.14)
        vis = enter * exit_a
        prog = fi / max(1, total_frames - 1)
        is_cta = (active_c["label"] == "Bulk_Order_CTA")

        bot_ov = scrim_base.copy()
        draw = ImageDraw.Draw(bot_ov)
        y_slide = int((1.0 - enter) * 32)
        alpha_main = int(255 * vis)

        if alpha_main > 8:
            tag_txt = active_c["tag"]
            tb = draw.textbbox((0, 0), tag_txt, font=f_sans_tag)
            tw = tb[2] - tb[0] + 44
            tx0 = (W - tw) // 2
            ty0 = (1410 - BOT_Y0) + y_slide
            draw.rounded_rectangle([tx0, ty0, tx0 + tw, ty0 + 48], radius=12, fill=(232, 32, 132, int(235 * vis)))
            draw.text((tx0 + 22, ty0 + 8), tag_txt, font=f_sans_tag, fill=(255, 255, 255, alpha_main))

            h1 = active_c["headline"]
            hb1 = draw.textbbox((0, 0), h1, font=f_disp_lg)
            hx1 = (W - (hb1[2] - hb1[0])) // 2
            hy1 = (1470 - BOT_Y0) + y_slide
            draw.text((hx1, hy1), h1, font=f_disp_lg, fill=(255, 255, 255, alpha_main), stroke_width=5, stroke_fill=(12, 12, 18, int(235 * vis)))

            h2 = active_c["highlight"]
            hb2 = draw.textbbox((0, 0), h2, font=f_disp_lg)
            hw2 = hb2[2] - hb2[0]
            hx2 = (W - hw2) // 2
            hy2 = (1564 - BOT_Y0) + y_slide
            pad_x = 26
            if is_cta:
                draw.rounded_rectangle([hx2 - pad_x, hy2 + 4, hx2 + hw2 + pad_x, hy2 + 98], radius=16, fill=(255, 255, 255, int(245 * vis)))
                draw.text((hx2, hy2), h2, font=f_disp_lg, fill=(18, 18, 24, alpha_main))
                sub_cta = "POS Rolls · Thermal Paper · Wholesale Cartons"
                sb = draw.textbbox((0, 0), sub_cta, font=f_cta_sm)
                sx = (W - (sb[2] - sb[0])) // 2
                draw.text((sx, (1678 - BOT_Y0) + y_slide), sub_cta, font=f_cta_sm, fill=(240, 240, 248, int(235 * vis)))
            else:
                draw.rounded_rectangle(
                    [hx2 - pad_x, hy2 + 4, hx2 + hw2 + pad_x, hy2 + 98],
                    radius=16,
                    fill=(18, 18, 24, int(225 * vis)),
                    outline=(236, 38, 138, int(220 * vis)),
                    width=3
                )
                draw.text((hx2, hy2), h2, font=f_disp_lg, fill=(255, 224, 102, alpha_main))

        bar_x0, bar_x1 = 84, W - 84
        by = 1848 - BOT_Y0
        draw.rounded_rectangle([bar_x0, by, bar_x1, by + 8], radius=4, fill=(255, 255, 255, 55))
        fill_x = bar_x0 + int((bar_x1 - bar_x0) * prog)
        if fill_x > bar_x0 + 4:
            draw.rounded_rectangle([bar_x0, by, fill_x, by + 8], radius=4, fill=(236, 38, 138, 235))

        composite_pil_roi(bgr, BOT_Y0, H, bot_ov)

    out_mp4 = os.path.join(OUT_VIDEO_DIR, "Reel-Variation-1-Dynamic-Hook-Cut.mp4")
    dur = stream_and_encode(
        clips=clips,
        xfade_frames=6,
        grade_mode="punchy",
        whip_transition=True,
        music_style="energetic",
        ui_fn=draw_ui_a,
        out_mp4=out_mp4
    )
    export_otio_timeline(
        "Reel Variation 1 - Dynamic Hook Cut (IG & TikTok)",
        clips,
        os.path.join(OUT_OTIO_DIR, "reel-variation-1-dynamic-hook.otio")
    )
    print(f"Rendered Variation 1: {out_mp4} ({dur:.2f}s, {os.path.getsize(out_mp4)/1024/1024:.2f} MB)")


def render_variation_b():
    clips = [
        {
            "file": "DSC_4255.MOV",
            "t_start": 3.20,
            "t_end": 7.00,
            "label": "01_Brand_Intro",
            "step": "01 / 04",
            "headline": "Every Roll Your Business Needs",
            "subline": "Crisp thermal & POS rolls — single units to cartons",
            "zoom0": 1.01,
            "zoom1": 1.06,
            "cy": 0.46
        },
        {
            "file": "DSC_4257.MOV",
            "t_start": 3.70,
            "t_end": 6.10,
            "label": "02_Consistent_Quality",
            "step": "02 / 04",
            "headline": "Smooth, Jam-Free Thermal Print",
            "subline": "Precision-wound rolls for retail checkouts & ATMs",
            "zoom0": 1.07,
            "zoom1": 1.02,
            "cy": 0.45
        },
        {
            "file": "DSC_4269.MOV",
            "t_start": 3.40,
            "t_end": 6.50,
            "label": "03_Multipack_Bundles",
            "step": "03 / 04",
            "headline": "Sealed Multi-Roll Value Packs",
            "subline": "Moisture-protected shrink bundles easy to restock",
            "zoom0": 1.02,
            "zoom1": 1.08,
            "cy": 0.44
        },
        {
            "file": "DSC_4266.MOV",
            "t_start": 4.15,
            "t_end": 7.25,
            "label": "04_Wholesale_Supply",
            "step": "04 / 04",
            "headline": "Order Direct from Rank Industries",
            "subline": "Send us a DM or call today for carton & bulk supply",
            "zoom0": 1.04,
            "zoom1": 1.09,
            "cy": 0.45
        }
    ]

    f_title = load_font(FONT_SANS_BOLD, 42)
    f_sub = load_font(FONT_SANS_REG, 27)
    f_badge = load_font(FONT_SANS_BOLD, 23)
    f_step = load_font(FONT_DISPLAY, 32)

    top_ov = Image.new("RGBA", (W, 80), (0, 0, 0, 0))
    td = ImageDraw.Draw(top_ov)
    td.rounded_rectangle([64, 10, 404, 62], radius=26, fill=(18, 18, 24, 178), outline=(255, 255, 255, 58), width=1)
    td.ellipse([84, 28, 100, 44], fill=(236, 38, 138, 255))
    td.text((114, 21), "RANK INDUSTRIES", font=f_badge, fill=(255, 255, 255, 242))

    BOT_Y0 = 1330
    BOT_H = 350

    def draw_ui_b(bgr, fi, total_frames, clip_windows):
        composite_pil_roi(bgr, 136, 216, top_ov)

        active_c = clip_windows[-1][2]
        s_cur, e_cur = 0, total_frames
        for s_f, e_f, c_info in clip_windows:
            if s_f <= fi < e_f:
                active_c = c_info
                s_cur, e_cur = s_f, e_f
                break

        elapsed = (fi - s_cur) / FPS
        rem = (e_cur - fi) / FPS
        enter = ease_out_cubic(min(1.0, elapsed / 0.30))
        exit_a = min(1.0, rem / 0.18)
        vis = enter * exit_a

        bot_ov = Image.new("RGBA", (W, BOT_H), (0, 0, 0, 0))
        draw = ImageDraw.Draw(bot_ov)
        card_y = (1365 - BOT_Y0) + int((1.0 - enter) * 24)
        card_h = 232
        alpha_card = int(222 * vis)
        alpha_txt = int(255 * vis)

        if alpha_txt > 8:
            draw.rounded_rectangle(
                [64, card_y, W - 64, card_y + card_h],
                radius=28,
                fill=(18, 19, 26, alpha_card),
                outline=(255, 255, 255, int(68 * vis)),
                width=2
            )
            draw.rounded_rectangle([92, card_y + 30, 102, card_y + card_h - 30], radius=5, fill=(236, 38, 138, alpha_txt))
            draw.text((124, card_y + 26), active_c["step"], font=f_step, fill=(236, 38, 138, alpha_txt))
            draw.text((222, card_y + 31), "PRODUCT SHOWCASE", font=f_badge, fill=(185, 190, 205, int(220 * vis)))
            draw.text((124, card_y + 76), active_c["headline"], font=f_title, fill=(255, 255, 255, alpha_txt))
            draw.text((124, card_y + 138), active_c["subline"], font=f_sub, fill=(212, 216, 228, int(235 * vis)))

        seg_w = 216
        gap = 18
        start_x = (W - (4 * seg_w + 3 * gap)) // 2
        active_idx = int(active_c["step"][:2]) - 1
        sy = 1632 - BOT_Y0
        for si in range(4):
            sx0 = start_x + si * (seg_w + gap)
            draw.rounded_rectangle([sx0, sy, sx0 + seg_w, sy + 8], radius=4, fill=(255, 255, 255, 65))
            if si < active_idx:
                draw.rounded_rectangle([sx0, sy, sx0 + seg_w, sy + 8], radius=4, fill=(255, 255, 255, 215))
            elif si == active_idx:
                local_p = (fi - s_cur) / max(1, e_cur - s_cur)
                fx1 = sx0 + max(8, int(seg_w * local_p))
                draw.rounded_rectangle([sx0, sy, fx1, sy + 8], radius=4, fill=(236, 38, 138, 245))

        composite_pil_roi(bgr, BOT_Y0, BOT_Y0 + BOT_H, bot_ov)

    out_mp4 = os.path.join(OUT_VIDEO_DIR, "Reel-Variation-2-Clean-Brand-Showcase.mp4")
    dur = stream_and_encode(
        clips=clips,
        xfade_frames=10,
        grade_mode="editorial",
        whip_transition=False,
        music_style="editorial",
        ui_fn=draw_ui_b,
        out_mp4=out_mp4
    )
    export_otio_timeline(
        "Reel Variation 2 - Clean Brand Showcase (IG & TikTok)",
        clips,
        os.path.join(OUT_OTIO_DIR, "reel-variation-2-brand-showcase.otio")
    )
    print(f"Rendered Variation 2: {out_mp4} ({dur:.2f}s, {os.path.getsize(out_mp4)/1024/1024:.2f} MB)")


if __name__ == "__main__":
    render_variation_a()
    render_variation_b()
    shutil.rmtree(TMP_DIR, ignore_errors=True)
    print("Both Reel variations rendered cleanly!")
