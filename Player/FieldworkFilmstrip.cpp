#include "FieldworkFilmstrip.h"

#include "Resources/ImageResource.h"
#include "Resources/VideoResource.h"
#include <QBuffer>
#include <QImage>
#include <QTransform>
#include <algorithm>

namespace DesktopSceneEngine::Player
{
namespace
{
constexpr int edge = 320;

QImage previewFrame(Resources::VideoResource& video, float seconds, bool firstFrameAfterSeek = false)
{
    const Resources::VideoFrameDecodeOptions options{edge, edge, nullptr, firstFrameAfterSeek};
    if (video.frameAt(seconds, options) != Resources::VideoFrameDecodeStatus::Ready) return {};
    const auto& frame = video.currentFrame();
    return QImage(static_cast<const uchar*>(frame.data), frame.width, frame.height,
        static_cast<qsizetype>(frame.rowStride), QImage::Format_RGBA8888);
}

bool nearBlack(const QImage& image)
{
    int light = 0;
    for (int y = 0; y < 8; ++y)
        for (int x = 0; x < 8; ++x)
            light += qGray(image.pixel((2*x+1)*image.width()/16, (2*y+1)*image.height()/16));
    return light < 64 * 18;
}

QImage videoPoster(Resources::VideoResource& video)
{
    const float duration = video.duration();
    // A poster can use the keyframe reached by the first seek. A dark opening warrants
    // decoding to the second timestamp even if both positions share that keyframe.
    auto image = previewFrame(video, std::min(duration / 3, 6.0f), true);
    if (image.isNull())
        image = previewFrame(video, 0);
    else if (nearBlack(image))
    {
        // The decoder owns the current pixels and reuses them on the next request.
        auto original = image.copy();
        image = previewFrame(video, std::min(2 * duration / 3, 18.0f));
        if (image.isNull() || nearBlack(image)) image = std::move(original);
    }
    if (image.isNull()) return {};
    const auto view = video.displayTransform();
    const QTransform orient(view.xx, view.xy, view.yx, view.yy, 0, 0);
    const auto size = orient.mapRect(QRectF(QPointF{}, image.size())).size();
    if (size.isEmpty()) return {};
    const double fit = edge / std::max(size.width(), size.height());
    return image.transformed(orient * QTransform::fromScale(fit, fit), Qt::SmoothTransformation);
}

QByteArray encode(const QImage& image)
{
    QByteArray jpeg;
    QBuffer buffer(&jpeg);
    if (!image.isNull() && buffer.open(QIODevice::WriteOnly)) image.save(&buffer, "JPEG", 79);
    return jpeg;
}
}

QJsonObject FieldworkFilmstrip::read(const Source& source)
{
    QByteArray jpeg;
    double duration = 0;
    const auto path = source.path.toStdWString();
    if (source.video)
    {
        Resources::VideoResource video;
        if (video.open(path))
        {
            duration = video.duration();
            jpeg = encode(videoPoster(video));
        }
    }
    else
    {
        Resources::ImageResource still;
        if (still.loadFromFile(path, edge))
        {
            const QImage pixels(still.data(), still.width(), still.height(),
                static_cast<qsizetype>(still.rowStride()), QImage::Format_RGBA8888);
            jpeg = encode(pixels.scaled(edge, edge, Qt::KeepAspectRatio, Qt::SmoothTransformation));
        }
    }
    return {{"jpeg", QString::fromLatin1(jpeg.toBase64())}, {"duration", duration}};
}
}
