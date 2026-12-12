#pragma once
#include <QHash>
#include <QJsonArray>
#include <QJsonObject>

namespace DesktopSceneEngine::Player
{
// Membership and filenames come from the snapshot already delivered to this
// Session page. Decoders never accept paths or URLs from browser messages.
class FieldworkFilmstrip
{
public:
    struct Source { QString path; bool video; };
    QString document;
    QHash<QString, Source> sources;

    void update(const QJsonObject& snapshot)
    {
        const auto id = snapshot.value("audioEffects").toObject().value("documentIncarnation").toString();
        const auto revision = snapshot.value("document").toObject().value("authoredRevision").toString();
        if (document == id && revision_ == revision) return;
        document = id;
        revision_ = revision;
        sources.clear();
        for (const auto& entry : snapshot.value("project").toObject().value("playlists").toArray())
            for (const auto& row : entry.toObject().value("items").toArray())
            {
                const auto item = row.toObject();
                sources.insert(item.value("id").toString(), {item.value("source").toString(), item.value("kind") == QJsonValue{"video"}});
            }
    }

    static QJsonObject read(const Source& source);

private:
    QString revision_;

};
}
