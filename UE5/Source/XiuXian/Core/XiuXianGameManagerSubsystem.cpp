#include "XiuXianGameManagerSubsystem.h"
#include "Engine/LevelStreamingDynamic.h"
#include "Kismet/GameplayStatics.h"

// Source/XiuXian/Core/XiuXianGameManagerSubsystem.cpp
void UXiuXianGameManagerSubsystem::ChangeScene(FName SceneId)
{
    if (bIsTransitioning || SceneId == CurrentSceneId) { return; }
    const FSceneCatalogEntry* Entry = SceneCatalog.Find(SceneId);
    if (!Entry || Entry->SubLevelName.IsNone() || Entry->SubLevel.IsNull()) { return; }

    UWorld* World = GetGameInstance() ? GetGameInstance()->GetWorld() : nullptr;
    if (!World) { return; }

    bIsTransitioning = true;
    PendingSceneId = SceneId;

    // 1) input lock + auto-save request
    if (AXiuXianPlayerController* PC = Cast<AXiuXianPlayerController>(World->GetFirstPlayerController()))
    {
        PC->PushInputMode(EXiuXianInputMode::Cinematic);
        PC->PlayFadeOut(Entry->FadeOutSeconds);                 // WBP_CinematicMask 0 -> 1
    }
    if (UXiuXianSaveManagerSubsystem* SaveManager = GetGameInstance()->GetSubsystem<UXiuXianSaveManagerSubsystem>())
    {
        SaveManager->RequestAutoSave();
    }

    // 2) after the fade-out (real-time ticker), start streaming the target level
    FadeTickerHandle = FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateWeakLambda(this,
        [this, World, Entry, SceneId](float)
    {
        PendingSubLevel = UGameplayStatics::GetStreamingLevel(World, Entry->SubLevelName);
        if (!PendingSubLevel)
        {
            FinishTransition(false);
            return false;
        }
        PendingSubLevel->OnLevelShown.AddDynamic(this, &UXiuXianGameManagerSubsystem::HandleSceneShown);
        PendingSubLevel->SetShouldBeLoaded(true);
        PendingSubLevel->SetShouldBeVisible(true);
        return false;
    }), Entry->FadeOutSeconds);

    // 3) hard timeout (10 s) — covers a missing sublevel or a broken reference
    TimeoutTickerHandle = FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateWeakLambda(this,
        [this](float)
    {
        if (bIsTransitioning) { FinishTransition(false); }
        return false;
    }), 10.f);
}

void UXiuXianGameManagerSubsystem::HandleSceneShown()
{
    if (!bIsTransitioning || !PendingSubLevel) { return; }

    UWorld* World = GetGameInstance()->GetWorld();
    const FSceneCatalogEntry* Entry = SceneCatalog.Find(PendingSceneId);
    if (!World || !Entry) { FinishTransition(false); return; }

    // 1) place the player at the destination PlayerStart
    if (APlayerController* PC = World->GetFirstPlayerController())
    {
        TArray<AActor*> Starts;
        UGameplayStatics::GetAllActorsOfClass(World, APlayerStart::StaticClass(), Starts);
        for (AActor* Actor : Starts)
        {
            if (APlayerStart* Start = Cast<APlayerStart>(Actor))
            {
                if (Start->PlayerStartTag == Entry->EntryPortalId)
                {
                    if (APawn* Pawn = PC->GetPawn())
                    {
                        Pawn->SetActorLocationAndRotation(Start->GetActorLocation(), Start->GetActorRotation(), false, nullptr, ETeleportType::TeleportPhysics);
                    }
                    PC->SetControlRotation(Start->GetActorRotation());
                    break;
                }
            }
        }
    }

    // 2) unload the previous sublevel only now
    if (CurrentSubLevel && CurrentSubLevel != PendingSubLevel)
    {
        CurrentSubLevel->SetShouldBeVisible(false);
        CurrentSubLevel->SetShouldBeLoaded(false);
    }

    // 3) commit + broadcast
    CurrentSubLevel = PendingSubLevel;
    CurrentSceneId = PendingSceneId;
    PendingSceneId = NAME_None;
    PendingSubLevel = nullptr;

    if (UWorld* W = World)
    {
        FSceneChangedMessage Msg{ CurrentSceneId };
        UXiuXianEventBusSubsystem::Get(W)->Broadcast(TAG_Event_Scene_Changed, Msg);
    }

    // 4) fade-in, then release input
    if (AXiuXianPlayerController* PC = Cast<AXiuXianPlayerController>(World->GetFirstPlayerController()))
    {
        PC->PlayFadeIn(Entry->FadeInSeconds, FSimpleDelegate::CreateWeakLambda(this, [this]() { FinishTransition(true); }));
    }
    else
    {
        FinishTransition(true);
    }
}

void UXiuXianGameManagerSubsystem::FinishTransition(bool bSuccess)
{
    FTSTicker::GetCoreTicker().RemoveTicker(FadeTickerHandle);
    FTSTicker::GetCoreTicker().RemoveTicker(TimeoutTickerHandle);
    FadeTickerHandle.Reset();
    TimeoutTickerHandle.Reset();

    if (PendingSubLevel)
    {
        PendingSubLevel->OnLevelShown.RemoveDynamic(this, &UXiuXianGameManagerSubsystem::HandleSceneShown);
        if (!bSuccess)
        {
            PendingSubLevel->SetShouldBeVisible(false);
            PendingSubLevel->SetShouldBeLoaded(false);
        }
    }
    PendingSubLevel = nullptr;
    PendingSceneId = NAME_None;

    if (UWorld* World = GetGameInstance() ? GetGameInstance()->GetWorld() : nullptr)
    {
        if (AXiuXianPlayerController* PC = Cast<AXiuXianPlayerController>(World->GetFirstPlayerController()))
        {
            if (bSuccess) { PC->PopInputMode(); }
            else          { PC->PlayFadeIn(0.2f); PC->PopInputMode(); /* + WBP_HUD toast"Cannot enter this area" */ }
        }
    }
    bIsTransitioning = false;
}
