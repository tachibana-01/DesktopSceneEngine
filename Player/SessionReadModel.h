#pragma once

#include <QJsonObject>
#include <QUuid>
#include <cstdint>
#include "SessionAuthoredOperation.h"

namespace DesktopSceneEngine::Player
{
class SessionApplication;

// Session-lifetime projection of the application authority and observed platform
// facts. Owns no Project/Engine copies and exposes no mutation API.
class SessionReadModel final
{
public:
    SessionReadModel(const SessionApplication& owner, QUuid incarnation);
    [[nodiscard]] QJsonObject snapshot() const;
    [[nodiscard]] const QUuid& sessionIncarnation() const { return incarnation_; }
    [[nodiscard]] QJsonObject bgmEditorHeader(const QUuid& permit, PlaylistId playlist) const;
    [[nodiscard]] QJsonObject bgmEditorSnapshot(const QUuid& permit, PlaylistId playlist, std::optional<ItemId> item) const;
    // Editor invalidation facts. The continuously changing clock is excluded.
    [[nodiscard]] QJsonObject signature() const;

private:
    [[nodiscard]] QJsonObject desktopSnapshot() const;
    [[nodiscard]] QJsonObject mediaImportSnapshot() const;
    const SessionApplication& owner_;
    const QUuid incarnation_;
};
}
