
import asyncio
import json
from pathlib import Path


class MediaProbeService:

    @staticmethod
    async def probe(source: Path) -> dict:
        process = await asyncio.create_subprocess_exec(
            "ffprobe",
            "-v", "error",
            "-select_streams", "v:0",
            "-show_entries",
            "stream=width,height,avg_frame_rate,codec_name:"
            "format=duration",
            "-of", "json",
            str(source),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )

        try:
            stdout, stderr = await asyncio.wait_for(
                process.communicate(),
                timeout=30,
            )
        except TimeoutError:
            process.kill()
            await process.wait()
            raise RuntimeError("FFprobe timed out")

        if process.returncode != 0:
            error = stderr.decode(errors="replace").strip()
            raise RuntimeError(f"FFprobe error: {error}")

        try:
            data = json.loads(stdout)
        except json.JSONDecodeError as error:
            raise RuntimeError("Invalid FFprobe response") from error

        streams = data.get("streams", [])
        format_data = data.get("format", {})

        if not streams:
            raise RuntimeError("Video stream not found")

        video = streams[0]

        duration_value = format_data.get("duration")
        duration = (
            float(duration_value)
            if duration_value is not None
            else None
        )

        return {
            "duration": duration,
            "width": video.get("width"),
            "height": video.get("height"),
            "fps": video.get("avg_frame_rate"),
            "video_codec": video.get("codec_name"),
        }
