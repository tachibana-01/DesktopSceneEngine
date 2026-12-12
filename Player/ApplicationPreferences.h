#pragma once

#include <DesktopSceneEngine/DisplayIdentity.h>
#include <DesktopSceneEngine/PresentationTarget.h>

#include <QTranslator>
#include <QSettings>

#include <memory>
#include <optional>

class QSettings;

namespace DesktopSceneEngine::Player
{

[[nodiscard]] QString currentProductTheme();
[[nodiscard]] bool setProductTheme(const QString& theme);

enum class UiLanguage
{
    English,
    SimplifiedChinese
};

struct ApplicationPreferences
{
    UiLanguage language = UiLanguage::English;
    bool highlightCanvasBoundary = false;
};

struct CanvasOutsidePreferenceRead
{
    std::optional<CanvasOutsideMode> value{};
    QSettings::Status status = QSettings::NoError;
};

class ApplicationTranslationState final
{
public:

    ApplicationTranslationState() = default;
    explicit ApplicationTranslationState(QString applicationTranslationPath);
    ~ApplicationTranslationState();

    ApplicationTranslationState(const ApplicationTranslationState&) = delete;
    ApplicationTranslationState& operator=(const ApplicationTranslationState&) = delete;

    [[nodiscard]] UiLanguage setLanguage(UiLanguage language);
    [[nodiscard]] UiLanguage activeLanguage() const noexcept;

private:

    QTranslator applicationTranslator_{};
    QTranslator qtBaseTranslator_{};
    UiLanguage activeLanguage_ = UiLanguage::English;
    const QString applicationTranslationPath_{};
};

class ApplicationPreferencesStore final
{
public:
    struct Location
    {
        QSettings::Format format;
        QSettings::Scope scope;
        QString fileName;
        QString organization;
        QString application;
        bool fallbacksEnabled;
        bool atomicSyncRequired;

        [[nodiscard]] std::unique_ptr<QSettings> open() const;
    };

    [[nodiscard]] static std::unique_ptr<QSettings> openPlayerSettings();
    explicit ApplicationPreferencesStore(QSettings& settings) noexcept;

    [[nodiscard]] Location location() const;
    [[nodiscard]] ApplicationPreferences load() const;

    QSettings::Status saveLanguage(UiLanguage language) const;

    [[nodiscard]] std::optional<UiLanguage> reloadLanguage() const;

    void saveHighlightCanvasBoundary(bool highlighted) const;

    [[nodiscard]] CanvasOutsidePreferenceRead loadCanvasOutsideMode(
        const DisplayId& displayId) const;

    QSettings::Status saveCanvasOutsideMode(
        const DisplayId& displayId,
        CanvasOutsideMode mode) const;

private:

    QSettings& settings_;
};

}
