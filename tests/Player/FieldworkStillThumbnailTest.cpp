#include "FieldworkFilmstrip.h"
#include "Resources/ImageResource.h"

#include <QCoreApplication>
#include <QDir>
#include <QImage>
#include <QTemporaryFile>
#include <iostream>
#include <stdexcept>

using namespace DesktopSceneEngine;

namespace
{
bool verify(const QString& path, bool required)
{
    Resources::ImageResource engine;
    const bool displayable = engine.loadFromFile(path.toStdWString());
    const auto response = Player::FieldworkFilmstrip::read({path, false});
    const auto jpeg = QByteArray::fromBase64(response.value("jpeg").toString().toLatin1());
    const auto thumbnail = QImage::fromData(jpeg, "JPEG");
    if (displayable != !thumbnail.isNull() || (required && !displayable))
        throw std::runtime_error("Engine and filmstrip support disagree for " + path.toStdString());
    if (displayable)
    {
        QImage full(engine.data(), engine.width(), engine.height(),
            static_cast<qsizetype>(engine.rowStride()), QImage::Format_RGBA8888);
        if (full.size() != QSize(640, 320) || thumbnail.size() != QSize(320, 160))
            throw std::runtime_error("Engine or filmstrip rotated the fixture or lost its aspect ratio");
        for (const QImage& image : {full, thumbnail})
        {
            const auto left = image.pixelColor(image.width() / 4, image.height() / 2);
            const auto right = image.pixelColor(image.width() * 3 / 4, image.height() / 2);
            if (left.red() <= 200 || left.green() >= 50 || right.green() <= 180 || right.red() >= 50)
                throw std::runtime_error((path + QStringLiteral(": %1 px red/green probes %2 %3").arg(image.width()).arg(left.name(), right.name())).toStdString());
        }
    }
    return displayable;
}
}

int main(int argc, char** argv)
{
    QCoreApplication app(argc, argv);
    if (argc != 2) return 1;
    const QDir fixtures(QString::fromLocal8Bit(argv[1]));
    try
    {
        verify(fixtures.filePath("Orientation6.jpg"), true);
        if (!QFileInfo::exists(fixtures.filePath("Still.webp")))
            throw std::runtime_error("WebP fixture is missing");
        const bool webp = verify(fixtures.filePath("Still.webp"), false);
        QTemporaryFile corrupt;
        if (!corrupt.open() || corrupt.write("invalid image", 13) != 13)
            throw std::runtime_error("Could not write the corrupt-file fixture");
        corrupt.close();
        if (verify(corrupt.fileName(), false)) throw std::runtime_error("Decoded corrupt file");
        std::cout << "EXIF 6 JPEG matched at 320x160; WebP "
                  << (webp ? "displayed in both" : "unavailable in both") << "; corrupt file unavailable in both\n";
        return 0;
    }
    catch (const std::exception& error)
    {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
