#pragma once
#include "CoreMinimal.h"

#include "Subsystems/WorldSubsystem.h"
#include "GameplayTagContainer.h"
#include "GameplayMessageSubsystem.h"
#include "Core/XiuXianMessages.h"
#include "XiuXianEventBusSubsystem.generated.h"
// Source/XiuXian/Core/XiuXianEventBusSubsystem.h
// World-scoped facade over Epic's UGameplayMessageSubsystem (GameplayMessageRouter plugin; the router itself is a
// GameInstanceSubsystem). It tracks every handle registered through Listen() and releases leftovers in Deinitialize().
// Subscription rules: Appendix A §A.1.
UCLASS()
class XIUXIAN_API UXiuXianEventBusSubsystem : public UWorldSubsystem
{
    GENERATED_BODY()
public:
    static UXiuXianEventBusSubsystem* Get(const UObject* WorldContextObject);

    virtual void Deinitialize() override
    {
        for (FGameplayMessageListenerHandle& Handle : TrackedHandles) { Handle.Unregister(); }
        TrackedHandles.Reset();
        Super::Deinitialize();
    }

    template <typename TPayload>
    void Broadcast(FGameplayTag Channel, const TPayload& Payload)
    {
        if (UGameplayMessageSubsystem* Bus = UGameplayMessageSubsystem::Get(this))
        {
            Bus->BroadcastMessage(Channel, Payload);
        }
    }

    template <typename TPayload, typename TOwner>
    FGameplayMessageListenerHandle Listen(FGameplayTag Channel, TOwner* Owner,
        void (TOwner::*Callback)(FGameplayTag, const TPayload&))
    {
        FGameplayMessageListenerHandle Handle = UGameplayMessageSubsystem::Get(this)
            ->RegisterListener<TOwner, TPayload>(Channel, Owner, Callback);
        TrackedHandles.Add(Handle);
        return Handle;
    }

private:
    TArray<FGameplayMessageListenerHandle> TrackedHandles;   // world-scoped listeners, auto-released on world teardown
};

// Usage (C++): broadcast
FRealmBrokenMessage Msg{OldStage, NewStage, /*bIsMajor=*/false};
UXiuXianEventBusSubsystem::Get(this)->Broadcast(TAG_Event_Realm_Broken, Msg);

// Usage (C++): listen (store the handle and Unregister in EndPlay / Destruct)
ListenerHandle = UXiuXianEventBusSubsystem::Get(this)->Listen<FRealmBrokenMessage>(
    TAG_Event_Realm_Broken, this, &AXiuXianHUD::OnRealmBroken);
