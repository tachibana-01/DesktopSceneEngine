#include "FieldworkFilmstrip.h"

#include <QCoreApplication>
#include <QDir>
#include <QImage>
#include <cmath>
#include <iostream>

using DesktopSceneEngine::Player::FieldworkFilmstrip;

namespace
{
bool checkPoster(const QString& path, QSize size, double duration, bool portrait)
{
    const auto response = FieldworkFilmstrip::read({path, true});
    const auto bytes = QByteArray::fromBase64(response.value("jpeg").toString().toLatin1());
    const auto poster = QImage::fromData(bytes, "JPEG");
    const double seconds = response.value("duration").toDouble();
    std::cout << QFileInfo(path).fileName().toStdString() << "  " << poster.width() << 'x' << poster.height()
              << "  " << seconds << " seconds\n";
    if (poster.size() != size || std::abs(seconds - duration) > 0.05) return false;
    // The FFV1 clip starts black. Its later picture is red on the left and green on the right.
    // The second clip carries a quarter turn left and double-width pixels.
    const auto red = poster.pixelColor(portrait ? size.width()/2 : size.width()/4,
                                       portrait ? 3*size.height()/4 : size.height()/2);
    const auto green = poster.pixelColor(portrait ? size.width()/2 : 3*size.width()/4,
                                         portrait ? size.height()/4 : size.height()/2);
    return red.red() > 200 && red.green() < 50 && green.green() > 200 && green.red() < 50;
}
}

int main(int argc, char** argv)
{
    QCoreApplication app(argc, argv);
    if (app.arguments().size() != 2) return 1;
    const QDir files(app.arguments().at(1));
    const bool landscape = checkPoster(files.filePath("Fade-in.mkv"), {320, 180}, 6.0, false);
    // The only keyframe is black. The retry must advance through the same GOP to its colored frames.
    const bool longGop = checkPoster(files.filePath("One-gop.mp4"), {320, 180}, 12.0, false);
    const bool portrait = checkPoster(files.filePath("Portrait.mp4"), {80, 320}, 2.0, true);
    const auto missing = FieldworkFilmstrip::read({files.filePath("missing.mp4"), true});
    return landscape && longGop && portrait && missing.value("jpeg").toString().isEmpty() ? 0 : 1;
}
