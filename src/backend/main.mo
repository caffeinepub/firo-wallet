import OrderedMap "mo:base/OrderedMap";
import Text "mo:base/Text";
import Iter "mo:base/Iter";
import OutCall "http-outcalls/outcall";
import Principal "mo:base/Principal";
import Time "mo:base/Time";
import Debug "mo:base/Debug";
import AccessControl "authorization/access-control";
import List "mo:base/List";
import MixinStorage "blob-storage/Mixin";
import Storage "blob-storage/Storage";

actor FiroWallet {
    let storage = Storage.new();
    include MixinStorage(storage);

    transient let textMap = OrderedMap.Make<Text>(Text.compare);
    transient let principalMap = OrderedMap.Make<Principal>(Principal.compare);
    transient let conversationMap = OrderedMap.Make<Text>(Text.compare);

    public type UserWalletData = {
        addresses : [Text];
        settings : [(Text, Text)];
        addressLabel : Text;
        addressType : Text;
    };

    public type UserProfile = {
        name : Text;
        avatarUrl : ?Text;
    };

    public type ChatMessage = {
        sender : Principal;
        receiver : Principal;
        content : Text;
        timestamp : Int;
    };

    public type Conversation = {
        participants : [Principal];
        messages : [ChatMessage];
        lastUpdated : Int;
    };

    var userSettings = principalMap.empty<OrderedMap.Map<Text, Text>>();
    var userWallets = principalMap.empty<UserWalletData>();
    var userProfiles = principalMap.empty<UserProfile>();
    var userMemberships : OrderedMap.Map<Principal, [Text]> = principalMap.empty();
    var followRelation : OrderedMap.Map<Principal, [Principal]> = principalMap.empty();
    var chatMessages = principalMap.empty<[ChatMessage]>();
    var activeConversations = conversationMap.empty<Conversation>();
    let accessControlState = AccessControl.initState();

    // FIRO API URLs
    let firoExplorerBaseUrl = "https://explorer.firo.org/api/";
    let campfireBaseUrl = "https://campfire.firo.org/api/v1/";
    let sparkApiUrl = "https://campfire.firo.org/api/v1/spark/";

    public shared ({ caller }) func initializeAccessControl() : async () {
        AccessControl.initialize(accessControlState, caller);
    };

    public query ({ caller }) func getCallerUserRole() : async AccessControl.UserRole {
        AccessControl.getUserRole(accessControlState, caller);
    };

    public shared ({ caller }) func assignCallerUserRole(user : Principal, role : AccessControl.UserRole) : async () {
        AccessControl.assignRole(accessControlState, caller, user, role);
    };

    public query ({ caller }) func isCallerAdmin() : async Bool {
        AccessControl.isAdmin(accessControlState, caller);
    };

    public query ({ caller }) func getCallerUserProfile() : async ?UserProfile {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only users can view profiles");
        };
        principalMap.get(userProfiles, caller);
    };

    public query ({ caller }) func getUserProfile(user : Principal) : async ?UserProfile {
        if (caller != user and not AccessControl.isAdmin(accessControlState, caller)) {
            Debug.trap("Unauthorized: Can only view your own profile");
        };
        principalMap.get(userProfiles, user);
    };

    public shared ({ caller }) func saveCallerUserProfile(profile : UserProfile) : async () {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only users can save profiles");
        };
        userProfiles := principalMap.put(userProfiles, caller, profile);
    };

    public shared ({ caller }) func setUserSetting(key : Text, value : Text) : async () {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only users can set settings");
        };
        let currentSettings = switch (principalMap.get(userSettings, caller)) {
            case null { textMap.empty<Text>() };
            case (?settings) { settings };
        };
        let updatedSettings = textMap.put(currentSettings, key, value);
        userSettings := principalMap.put(userSettings, caller, updatedSettings);
    };

    public query ({ caller }) func getUserSetting(key : Text) : async ?Text {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only users can get settings");
        };
        switch (principalMap.get(userSettings, caller)) {
            case null { null };
            case (?settings) { textMap.get(settings, key) };
        };
    };

    public query ({ caller }) func getAllSettings() : async [(Text, Text)] {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only users can get all settings");
        };
        switch (principalMap.get(userSettings, caller)) {
            case null { [] };
            case (?settings) { Iter.toArray(textMap.entries(settings)) };
        };
    };

    // NOTE: This is the public transform function required for HTTP outcalls; no authentication needed
    // This must remain *publicly accessible* so the IC can use it for HTTP outcalls
    public query func transform(input : OutCall.TransformationInput) : async OutCall.TransformationOutput {
        OutCall.transform(input);
    };

    public shared ({ caller }) func fetchFiroBalance(address : Text) : async Text {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can fetch balance");
        };
        let explorerApiUrl = firoExplorerBaseUrl # "address/" # address # "/balance";
        let campfireApiUrl = campfireBaseUrl # "address/" # address # "/balance";
        try {
            await OutCall.httpGetRequest(campfireApiUrl, [], transform);
        } catch (e1) {
            await OutCall.httpGetRequest(explorerApiUrl, [], transform);
        };
    };

    public shared ({ caller }) func fetchTransactionHistory(address : Text) : async Text {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can fetch transaction history");
        };

        let explorerApiUrl = firoExplorerBaseUrl # "address/" # address # "/transactions";
        let campfireApiUrl = campfireBaseUrl # "address/" # address # "/transactions";
        try {
            await OutCall.httpGetRequest(campfireApiUrl, [], transform);
        } catch (e1) {
            await OutCall.httpGetRequest(explorerApiUrl, [], transform);
        };
    };

    // New functions for Spark address support
    public shared ({ caller }) func validateSparkAddress(sparkAddress : Text) : async Text {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can validate Spark addresses");
        };
        let validateUrl = sparkApiUrl # "validate?address=" # sparkAddress;
        let campfireApiUrl = campfireBaseUrl # "address/validate?address=" # sparkAddress;
        try {
            await OutCall.httpGetRequest(validateUrl, [], transform);
        } catch (e1) {
            await OutCall.httpGetRequest(campfireApiUrl, [], transform);
        };
    };

    // New function: Fetch Spark balance for spark address
    public shared ({ caller }) func fetchSparkBalance(sparkAddress : Text) : async Text {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can fetch Spark balance");
        };
        let balanceUrl = sparkApiUrl # "balance/" # sparkAddress;
        let explorerApiUrl = firoExplorerBaseUrl # "address/" # sparkAddress # "/balance";
        try {
            await OutCall.httpGetRequest(balanceUrl, [], transform);
        } catch (e1) {
            await OutCall.httpGetRequest(explorerApiUrl, [], transform);
        };
    };

    // New function: Fetch Spark transaction history for sparkAddress
    public shared ({ caller }) func fetchSparkTransactionHistory(sparkAddress : Text) : async Text {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can fetch Spark transaction history");
        };
        let txHistoryUrl = sparkApiUrl # "transactions/" # sparkAddress;
        let explorerApiUrl = firoExplorerBaseUrl # "address/" # sparkAddress # "/transactions";
        try {
            await OutCall.httpGetRequest(txHistoryUrl, [], transform);
        } catch (e1) {
            await OutCall.httpGetRequest(explorerApiUrl, [], transform);
        };
    };

    public shared ({ caller }) func storeUserWalletData(walletData : UserWalletData) : async () {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can store wallet data");
        };
        userWallets := principalMap.put(userWallets, caller, walletData);
    };

    public query ({ caller }) func getUserWalletData() : async ?UserWalletData {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can retrieve wallet data");
        };
        principalMap.get(userWallets, caller);
    };

    public shared ({ caller }) func deleteUserWalletData() : async () {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can delete wallet data");
        };
        userWallets := principalMap.delete(userWallets, caller);
    };

    public shared ({ caller }) func validateFiroAddress(address : Text) : async Text {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can validate addresses");
        };

        let campfireApiUrl = campfireBaseUrl # "address/validate?address=" # address;
        let explorerApiUrl = firoExplorerBaseUrl # "address/validate?address=" # address;

        try {
            await OutCall.httpGetRequest(campfireApiUrl, [], transform);
        } catch (e1) {
            await OutCall.httpGetRequest(explorerApiUrl, [], transform);
        };
    };

    public shared ({ caller }) func broadcastTransaction(signedTx : Text) : async Text {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can broadcast transactions");
        };

        let campfireApiUrl = campfireBaseUrl # "transaction/broadcast";
        await OutCall.httpPostRequest(campfireApiUrl, [], signedTx, transform);
    };

    // Public query - node connection status is public information, no authentication required
    // This allows both authenticated users and anonymous guests to check node health
    public query func getNodeConnectionStatus() : async [(Text, Bool)] {
        [
            ("https://campfire.firo.org/api/v1", true),
            ("https://firo.org/api", true),
        ];
    };

    public shared ({ caller }) func sendMessage(receiver : Principal, content : Text) : async Bool {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can send messages");
        };
        let message : ChatMessage = {
            sender = caller;
            receiver;
            content;
            timestamp = Time.now();
        };

        chatMessages := switch (principalMap.get(chatMessages, caller)) {
            case (null) {
                principalMap.put(chatMessages, caller, [message]);
            };
            case (?list) {
                let updatedList = List.reverse<ChatMessage>(List.push(message, List.reverse(List.fromArray(list))));
                principalMap.put(chatMessages, caller, List.toArray(updatedList));
            };
        };

        let conversationId = generateConversationId(caller, receiver);
        activeConversations := switch (conversationMap.get(activeConversations, conversationId)) {
            case (null) {
                let conversation : Conversation = {
                    participants = [caller, receiver];
                    messages = [message];
                    lastUpdated = Time.now();
                };
                conversationMap.put(activeConversations, conversationId, conversation);
            };
            case (?conversation) {
                let updatedMessages = List.reverse<ChatMessage>(
                    List.push(message, List.reverse(List.fromArray(conversation.messages)))
                );
                let updatedConversation : Conversation = {
                    participants = conversation.participants;
                    messages = List.toArray(updatedMessages);
                    lastUpdated = Time.now();
                };
                conversationMap.put(activeConversations, conversationId, updatedConversation);
            };
        };

        true;
    };

    func generateConversationId(sender : Principal, receiver : Principal) : Text {
        let senderText = Principal.toText(sender);
        let receiverText = Principal.toText(receiver);
        if (senderText < receiverText) {
            senderText # receiverText;
        } else {
            receiverText # senderText;
        };
    };

    public query ({ caller }) func getChatHistory(withPrincipal : Principal) : async [ChatMessage] {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can get chat history");
        };
        let conversationId = generateConversationId(caller, withPrincipal);
        switch (conversationMap.get(activeConversations, conversationId)) {
            case null {
                [];
            };
            case (?conversation) {
                conversation.messages;
            };
        };
    };

    // New function: Get all active chats for the caller
    public query ({ caller }) func getActiveChats() : async [Conversation] {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can get active chats");
        };
        var userConversations = List.nil<Conversation>();
        for ((conversationId, conversation) in conversationMap.entries(activeConversations)) {
            // Check if caller is a participant in this conversation
            let isParticipant = List.some(
                List.fromArray(conversation.participants),
                func(p : Principal) : Bool {
                    Principal.equal(p, caller);
                },
            );
            if (isParticipant) {
                userConversations := List.push(conversation, userConversations);
            };
        };
        List.toArray(List.reverse(userConversations));
    };

    public shared ({ caller }) func followWallet(walletOwner : Principal) : async Bool {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can follow wallets");
        };

        followRelation := switch (principalMap.get(followRelation, caller)) {
            case (null) {
                principalMap.put(followRelation, caller, [walletOwner]);
            };
            case (?existingList) {
                let existingFollowsList = List.fromArray(existingList);
                if (not List.some(
                    existingFollowsList,
                    func(p : Principal) : Bool {
                        Principal.equal(p, walletOwner);
                    },
                )) {
                    let updatedFollows = List.reverse(List.push(walletOwner, List.reverse(existingFollowsList)));
                    principalMap.put(followRelation, caller, List.toArray(updatedFollows));
                } else {
                    followRelation;
                };
            };
        };
        true;
    };

    public shared ({ caller }) func unfollowWallet(walletOwner : Principal) : async Bool {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can unfollow wallets");
        };
        followRelation := principalMap.put(followRelation, caller, List.toArray(List.filter(
            List.fromArray(
                switch (principalMap.get(followRelation, caller)) {
                    case (?followsList) {
                        followsList;
                    };
                    case null { [] };
                },
            ),
            func(p : Principal) : Bool { not Principal.equal(p, walletOwner) },
        )));
        true;
    };

    public shared ({ caller }) func joinWalletMembership(walletAddress : Text) : async Bool {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can join memberships");
        };
        userMemberships := switch (principalMap.get(userMemberships, caller)) {
            case (null) {
                principalMap.put(userMemberships, caller, [walletAddress]);
            };
            case (?list) {
                let listWithMembership = List.reverse(List.push(walletAddress, List.reverse(List.fromArray(list))));
                principalMap.put(userMemberships, caller, List.toArray(listWithMembership));
            };
        };
        true;
    };

    public shared ({ caller }) func leaveWalletMembership(walletAddress : Text) : async Bool {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can leave memberships");
        };
        userMemberships := principalMap.put(userMemberships, caller, List.toArray(List.filter(
            List.fromArray(
                switch (principalMap.get(userMemberships, caller)) {
                    case (?membershipList) {
                        membershipList;
                    };
                    case null { [] };
                },
            ),
            func(addr : Text) : Bool { addr != walletAddress },
        )));
        true;
    };

    public query ({ caller }) func getUserMemberships() : async [Text] {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can get their memberships");
        };
        switch (principalMap.get(userMemberships, caller)) {
            case (?membershipList) { membershipList };
            case null { [] };
        };
    };

    // New function: Get all members of a specific wallet
    public query ({ caller }) func getWalletMembers(walletAddress : Text) : async [Principal] {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can view wallet members");
        };
        var members = List.nil<Principal>();
        for ((principal, membershipList) in principalMap.entries(userMemberships)) {
            for (addr in List.toIter(List.fromArray(membershipList))) {
                if (addr == walletAddress) {
                    members := List.push(principal, members);
                };
            };
        };
        List.toArray(List.reverse(members));
    };

    public query ({ caller }) func getFollowers() : async [Principal] {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can get followers");
        };
        var followers = List.nil<Principal>();
        for ((follower, followedList) in principalMap.entries(followRelation)) {
            for (walletOwner in List.toIter(List.fromArray(followedList))) {
                if (Principal.equal(walletOwner, caller)) {
                    followers := List.push(follower, followers);
                };
            };
        };
        List.toArray(List.reverse(followers));
    };

    // New function: Get list of wallets the caller is following
    public query ({ caller }) func getFollowing() : async [Principal] {
        if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
            Debug.trap("Unauthorized: Only authenticated users can get following list");
        };
        switch (principalMap.get(followRelation, caller)) {
            case (?followingList) { followingList };
            case null { [] };
        };
    };
};
