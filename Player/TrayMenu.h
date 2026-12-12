#pragma once

#include <QMenu>

namespace DesktopSceneEngine::Player
{
// Qt still owns popup activation, traversal, keyboard handling and dismissal.
class TrayMenu final : public QMenu
{
public:
    TrayMenu();
    QMenu* insertRole(const QString& label, bool launcher);
    void clearRoles();

    QAction* showAll;
    QAction* closeAll;
};
}
