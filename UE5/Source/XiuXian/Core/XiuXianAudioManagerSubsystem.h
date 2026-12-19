#pragma once
#include "CoreMinimal.h"

#include "Subsystems/GameInstanceSubsystem.h"
#include "XiuXianAudioManagerSubsystem.generated.h"
// Source/XiuXian/Core/XiuXianAudioManagerSubsystem.h
UENUM(BlueprintType)
enum class EXiuXianAudioBus : uint8 { Master, Bgm, Sfx, Amb };

UCLASS()
class XIUXIAN_API UXiuXianAudioManagerSubsystem : public UGameInstanceSubsystem
{
    GENERATED_BODY()
public:
    static UXiuXianAudioManagerSubsystem* Get(const UObject* WorldContextObject);

    UFUNCTION(BlueprintCallable) void PlayBgm(FName BgmId, float FadeSeconds = 1.5f);   // crossfade two UAudioComponents
    UFUNCTION(BlueprintCallable) void StopBgm(float FadeSeconds = 1.0f);
    UFUNCTION(BlueprintCallable) void PlayUiSound(FName CueId);                          // lookup S_UI_<CueId>, 2D, CON_UI
    UFUNCTION(BlueprintCallable) void PlaySfxAtLocation(FName CueId, const FVector& Location, bool bHeavy = false);
    UFUNCTION(BlueprintCallable) void PlayAmbience(FName AmbienceId, float FadeSeconds = 2.0f);
    UFUNCTION(BlueprintCallable) void ApplyZoneAudio(const FZoneRow& Zone);              // BGM + ambience switches
    UFUNCTION(BlueprintCallable) void SetBusVolume(EXiuXianAudioBus Bus, float Volume01);

private:
    UPROPERTY() TObjectPtr<UAudioComponent> CurrentBgm;
    UPROPERTY() TObjectPtr<UAudioComponent> PreviousBgm;     // faded out during the crossfade
};

// PlayBgm(BgmId, Fade):
//   PreviousBgm->FadeOut(Fade, 0.f);
//   CurrentBgm = UGameplayStatics::SpawnSound2D(World, LoadBgm(BgmId), 1.f, 1.f, 0.f, nullptr, false, false);
//   CurrentBgm->FadeIn(Fade, 1.f);
