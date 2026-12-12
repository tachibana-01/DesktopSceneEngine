#pragma once

#include <QDir>
#include <QStandardPaths>

namespace DesktopSceneEngine::Player
{
inline QString sessionWebViewProfile()
{
    return QDir(QStandardPaths::writableLocation(QStandardPaths::AppLocalDataLocation))
        .filePath(QStringLiteral("WebView2-Session"));
}
}
